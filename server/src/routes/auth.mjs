import { problems } from '../http.mjs';
import { Validator } from '../validate.mjs';
import {
  verifyPassword,
  hashPassword,
  publicUser,
  isAdminRole,
  createRefreshSession,
  readRefreshSession,
  destroyRefreshSession,
  buildSessionResponse,
  // buildCookie,
  clearCookie,
  readRefreshCookie,
  makeSessionAudit,
} from '../auth.mjs';

export function registerAuthRoutes(router) {
  router.post('/api/v1/admin/auth/login', async (ctx) => {
    const { app, body, req, res } = ctx;
    const v = new Validator();
    const username = v.string('username', body?.username, { min: 3, max: 120, label: 'Username' });
    const password = v.string('password', body?.password, { min: 8, max: 200, label: 'Password', trim: false });
    v.check();

    const throttleKey = `throttle:login:${ctx.ip}:${username.toLowerCase()}`;
    const attempts = await app.store.incr(throttleKey, app.config.loginWindowSeconds);
    if (attempts > app.config.loginMaxAttempts) {
      makeSessionAudit(app, {
        action: 'admin.login.throttled',
        actor: null,
        req,
        entityType: 'auth',
        entityId: null,
        statusCode: 429,
      });
      throw problems.tooManyRequests(
        `Too many sign-in attempts. Please try again in ${Math.ceil(app.config.loginWindowSeconds / 60)} minutes.`,
        app.config.loginWindowSeconds,
      );
    }

    const user =
      app.db.get('SELECT * FROM users WHERE lower(email) = ?', username.toLowerCase()) ||
      app.db.get('SELECT * FROM users WHERE mobile = ?', username.trim());
    const ok = Boolean(user && user.password_hash && verifyPassword(password, user.password_hash));
    if (!ok || !isAdminRole(user.role)) {
      makeSessionAudit(app, {
        action: 'admin.login.failed',
        actor: user ? { id: user.id, name: user.name || user.email } : null,
        req,
        entityType: 'auth',
        entityId: user?.id ?? null,
        statusCode: 401,
      });
      throw problems.unauthorized('Invalid username or password.');
    }

    await app.store.del(throttleKey);
    const refreshToken = await createRefreshSession(app, user.id);
    const session = await buildSessionResponse(app, req, user, refreshToken);
    res.setHeader('Set-Cookie', session.cookie);
    makeSessionAudit(app, {
      action: 'admin.login',
      actor: user,
      req,
      entityType: 'auth',
      entityId: user.id,
      statusCode: 200,
    });
    return { session: session.session };
  });

  router.post('/api/v1/admin/auth/refresh', async (ctx) => {
    const { app, req, res } = ctx;
    const token = readRefreshCookie(app, req);
    const record = await readRefreshSession(app, token);
    if (!record) {
      res.setHeader('Set-Cookie', clearCookie(app, req));
      throw problems.unauthorized('Your session has expired. Please sign in again.');
    }
    const user = app.db.get('SELECT * FROM users WHERE id = ?', record.userId);
    if (!user || !isAdminRole(user.role)) {
      await destroyRefreshSession(app, token);
      res.setHeader('Set-Cookie', clearCookie(app, req));
      throw problems.unauthorized('Your account no longer has admin access.');
    }
    // Rotate the refresh token on every use.
    await destroyRefreshSession(app, token);
    const nextToken = await createRefreshSession(app, user.id);
    const session = await buildSessionResponse(app, req, user, nextToken);
    res.setHeader('Set-Cookie', session.cookie);
    makeSessionAudit(app, {
      action: 'admin.refresh',
      actor: user,
      req,
      entityType: 'auth',
      entityId: user.id,
      statusCode: 200,
    });
    return { session: session.session };
  });

  router.post('/api/v1/admin/auth/logout', async (ctx) => {
    const { app, req, res } = ctx;
    const token = readRefreshCookie(app, req);
    let user = null;
    if (token) {
      const record = await readRefreshSession(app, token);
      if (record) user = app.db.get('SELECT * FROM users WHERE id = ?', record.userId) ?? null;
      await destroyRefreshSession(app, token);
    }
    res.setHeader('Set-Cookie', clearCookie(app, req));
    if (user) {
      makeSessionAudit(app, {
        action: 'admin.logout',
        actor: user,
        req,
        entityType: 'auth',
        entityId: user.id,
        statusCode: 204,
      });
    }
    return undefined;
  });

  router.post('/api/v1/admin/auth/change-password', async (ctx) => {
    const { app, body, req, res, user } = ctx;
    const v = new Validator();
    const currentPassword = v.string('currentPassword', body?.currentPassword, { min: 8, max: 200, label: 'Current password', trim: false });
    const newPassword = v.string('newPassword', body?.newPassword, { min: 8, max: 200, label: 'New password', trim: false });
    v.check();
    if (currentPassword === newPassword) {
      throw problems.badRequest('New password must be different from the current password.');
    }

    const row = app.db.get('SELECT * FROM users WHERE id = ?', user.id);
    if (!row || !row.password_hash || !isAdminRole(row.role)) {
      throw problems.unauthorized('Your account no longer has admin access.');
    }
    if (!verifyPassword(currentPassword, row.password_hash)) {
      throw problems.unauthorized('Current password is incorrect.');
    }

    const nextHash = hashPassword(newPassword);
    app.db.run('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?', nextHash, ctx.now, row.id);

    const token = readRefreshCookie(app, req);
    if (token) await destroyRefreshSession(app, token);
    res.setHeader('Set-Cookie', clearCookie(app, req));

    makeSessionAudit(app, {
      action: 'admin.password.changed',
      actor: row,
      req,
      entityType: 'user',
      entityId: row.id,
      statusCode: 204,
    });
    return undefined;
  }, { auth: true, roles: ['ADMIN', 'SUPER_ADMIN'] });

  // ── public user profile (access-token protected) ────────────────────────
  router.get(
    '/api/v1/users/me',
    async (ctx) => publicUser(ctx.user),
    { auth: true },
  );

  router.patch(
    '/api/v1/users/me',
    async (ctx) => {
      const { app, body, user } = ctx;
      const v = new Validator();
      const name = v.optionalString('name', body?.name, { max: 120, label: 'Name' });
      const email = v.email('email', body?.email);
      v.check();
      if (email) {
        const clash = app.db.get('SELECT id FROM users WHERE lower(email) = ? AND id <> ?', email, user.id);
        if (clash) throw problems.conflict('That email address is already in use.');
      }
      app.db.run(
        'UPDATE users SET name = COALESCE(?, name), email = COALESCE(?, email), updated_at = ? WHERE id = ?',
        name ?? null,
        email ?? null,
        ctx.now,
        user.id,
      );
      const updated = app.db.get('SELECT * FROM users WHERE id = ?', user.id);
      return publicUser(updated);
    },
    { auth: true },
  );
}
