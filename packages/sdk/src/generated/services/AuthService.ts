/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { RequestOtpDto } from '../models/RequestOtpDto';
import type { VerifyOtpDto } from '../models/VerifyOtpDto';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';
export class AuthService {
  /**
   * Request a 6-digit login OTP for an Indian mobile.
   * @returns any OTP dispatched (or cooldown returned).
   * @throws ApiError
   */
  public static authControllerRequestOtp({
    requestBody,
  }: {
    requestBody: RequestOtpDto,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/auth/otp/request',
      body: requestBody,
      mediaType: 'application/json',
    });
  }
  /**
   * Verify the OTP and start a session.
   * @returns any
   * @throws ApiError
   */
  public static authControllerVerifyOtp({
    requestBody,
  }: {
    requestBody: VerifyOtpDto,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/auth/otp/verify',
      body: requestBody,
      mediaType: 'application/json',
    });
  }
  /**
   * Rotate refresh token and issue a new access token.
   * @returns any
   * @throws ApiError
   */
  public static authControllerRefresh(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/auth/refresh',
    });
  }
  /**
   * Invalidate the current refresh token family.
   * @returns void
   * @throws ApiError
   */
  public static authControllerLogout(): CancelablePromise<void> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/auth/logout',
    });
  }
}
