/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';
export class EnquiriesService {
  /**
   * @returns any Enquiry created successfully.
   * @throws ApiError
   */
  public static enquiriesControllerSubmit(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/enquiries',
    });
  }
  /**
   * @returns any Create a presigned upload URL for a Price Beat quotation.
   * @throws ApiError
   */
  public static enquiriesControllerPresignPriceBeatQuotation(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/enquiries/price-beat/quotation/presign',
    });
  }
  /**
   * @returns any Price Beat challenge enquiry created successfully.
   * @throws ApiError
   */
  public static enquiriesControllerSubmitPriceBeatChallenge(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'POST',
      url: '/api/v1/enquiries/price-beat',
    });
  }
  /**
   * @returns any Anonymised recent Price Beat challenges for the public feed.
   * @throws ApiError
   */
  public static enquiriesControllerListRecentPriceBeatChallenges(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/enquiries/price-beat/recent',
    });
  }
}
