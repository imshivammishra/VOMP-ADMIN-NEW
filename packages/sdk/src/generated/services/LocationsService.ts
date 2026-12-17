/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';
export class LocationsService {
  /**
   * @returns any Cities that currently have published venues.
   * @throws ApiError
   */
  public static visitorLocationControllerCities(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/public/location/cities',
    });
  }
  /**
   * @returns any Search all active cities by name (typeahead).
   * @throws ApiError
   */
  public static visitorLocationControllerCitySearch(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/public/location/city-search',
    });
  }
  /**
   * @returns any Visitor location preference for this browser session.
   * @throws ApiError
   */
  public static visitorLocationControllerSession({
    sessionId,
  }: {
    sessionId: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/public/location/sessions/{sessionId}',
      path: {
        'sessionId': sessionId,
      },
    });
  }
  /**
   * @returns any Clear the visitor location preference for this browser session.
   * @throws ApiError
   */
  public static visitorLocationControllerClear({
    sessionId,
  }: {
    sessionId: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'DELETE',
      url: '/api/v1/public/location/sessions/{sessionId}',
      path: {
        'sessionId': sessionId,
      },
    });
  }
  /**
   * @returns any Create or update a visitor location preference.
   * @throws ApiError
   */
  public static visitorLocationControllerUpsert(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'PUT',
      url: '/api/v1/public/location/sessions',
    });
  }
}
