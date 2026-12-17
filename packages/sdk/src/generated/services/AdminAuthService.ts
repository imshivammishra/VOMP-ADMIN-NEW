/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { AdminLoginDto } from '../models/AdminLoginDto';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';
export class AdminAuthService {
  /**
   * Admin username/password login.
   * @returns any Admin session started.
   * @throws ApiError
   */
  public static adminAuthControllerLogin({
    requestBody,
  }: {
    requestBody: AdminLoginDto,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/auth/login',
      body: requestBody,
      mediaType: 'application/json',
    });
  }
  /**
   * Rotate admin refresh token and issue a new access token.
   * @returns any
   * @throws ApiError
   */
  public static adminAuthControllerRefresh(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/auth/refresh',
    });
  }
  /**
   * Invalidate the current admin refresh token family.
   * @returns void
   * @throws ApiError
   */
  public static adminAuthControllerLogout(): CancelablePromise<void> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/admin/auth/logout',
    });
  }
}
