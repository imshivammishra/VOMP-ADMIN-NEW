/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';
export class UsersService {
  /**
   * @returns any Current user profile.
   * @throws ApiError
   */
  public static usersControllerMe(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/users/me',
    });
  }
  /**
   * @returns any Updated user profile.
   * @throws ApiError
   */
  public static usersControllerUpdateMe(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'PATCH',
      url: '/api/v1/users/me',
    });
  }
  /**
   * @returns any Associate an anonymous location session with the current user.
   * @throws ApiError
   */
  public static usersControllerLinkLocationSession(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/users/me/location-session',
    });
  }
}
