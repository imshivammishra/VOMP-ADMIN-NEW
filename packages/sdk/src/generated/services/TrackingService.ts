/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';
export class TrackingService {
  /**
   * Ingest a batch of client-side tracking events.
   * @returns any Counts of accepted vs rejected events.
   * @throws ApiError
   */
  public static trackingControllerIngest(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/tracking/events',
    });
  }
}
