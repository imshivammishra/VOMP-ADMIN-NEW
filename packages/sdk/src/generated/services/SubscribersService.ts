/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';
export class SubscribersService {
  /**
   * @returns any Subscribe an email to the newsletter (idempotent).
   * @throws ApiError
   */
  public static subscribersControllerSubscribe(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/subscribers',
    });
  }
  /**
   * @returns any Verify an unsubscribe token and return a masked email.
   * @throws ApiError
   */
  public static subscribersControllerVerifyUnsubscribe(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/subscribers/unsubscribe/verify',
    });
  }
  /**
   * @returns any Unsubscribe an email via its token (idempotent).
   * @throws ApiError
   */
  public static subscribersControllerSubmitUnsubscribe(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/subscribers/unsubscribe',
    });
  }
}
