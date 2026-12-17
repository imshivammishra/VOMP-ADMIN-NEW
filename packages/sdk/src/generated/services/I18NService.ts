/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';
export class I18NService {
  /**
   * @returns any Public active translation dictionary by locale.
   * @throws ApiError
   */
  public static i18NControllerPublicDictionary(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/public/i18n',
    });
  }
  /**
   * @returns any Supported public translation locales.
   * @throws ApiError
   */
  public static i18NControllerLocales(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/public/i18n/locales',
    });
  }
}
