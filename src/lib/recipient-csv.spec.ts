// Developed by Builtify.

import { describe, expect, it } from 'vitest';

import { buildSampleCsv, parseRecipientCsv } from './recipient-csv';

describe('recipient-csv', () => {
  it('parses quoted CSV rows and assigns stable row ids', () => {
    const parsed = parseRecipientCsv(
      'email,name,notes\r\n"guest@example.com","Asha, Sharma","Line 1\nLine 2"\r\n',
      ['name', 'notes'],
    );

    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0]!.id).toBeTruthy();
    expect(parsed.rows[0]!.email).toBe('guest@example.com');
    expect(parsed.rows[0]!.values).toEqual({
      name: 'Asha, Sharma',
      notes: 'Line 1\nLine 2',
    });
  });

  it('keeps normal sample CSV values unchanged', () => {
    const csv = buildSampleCsv(['name', 'city']);
    const lines = csv.split('\r\n');

    expect(lines[0]).toBe('email,name,city');
    expect(lines[1]).toBe('guest@example.com,Aarav Sharma,Jaipur');
  });

  it('guards formula-like CSV cells with a leading apostrophe', () => {
    const csv = buildSampleCsv(['=danger']);
    const lines = csv.split('\r\n');

    expect(lines[0]).toBe("email,'=danger");
    expect(lines[1]).toBe("guest@example.com,'=danger-value");
  });

  it('ignores system unsubscribe columns when importing exported recipient CSVs', () => {
    const parsed = parseRecipientCsv(
      'email,name,unsubscribe_url,unsubscribeUrl\r\nguest@example.com,Asha,https://venueonmyplate.in/unsubscribe?token=abc,https://venueonmyplate.in/unsubscribe?token=def\r\n',
      ['name'],
    );

    expect(parsed.extraColumns).toEqual([]);
    expect(parsed.missingColumns).toEqual([]);
    expect(parsed.rows[0]!.values).toMatchObject({
      name: 'Asha',
      unsubscribe_url: 'https://venueonmyplate.in/unsubscribe?token=abc',
      unsubscribeUrl: 'https://venueonmyplate.in/unsubscribe?token=def',
    });
  });
});