/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';
export class VenuesService {
  /**
   * @returns any Dynamic venue filters and localities for public listing.
   * @throws ApiError
   */
  public static publicVenueFiltersControllerList(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/venues/filters',
    });
  }
  /**
   * @returns any Paginated list of published venues.
   * @throws ApiError
   */
  public static venuesControllerList(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/venues',
    });
  }
  /**
   * @returns any Published venues selected for the home page.
   * @throws ApiError
   */
  public static venuesControllerHome(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/venues/home',
    });
  }
  /**
   * @returns any Dynamic home gallery items from top-rated published venues.
   * @throws ApiError
   */
  public static venuesControllerHomeGallery(): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/venues/home/gallery',
    });
  }
  /**
   * @returns any Full venue detail by slug.
   * @throws ApiError
   */
  public static venuesControllerBySlug({
    slug,
  }: {
    slug: string,
  }): CancelablePromise<any> {
    return __request(OpenAPI, {
      method: 'GET',
      url: '/api/v1/venues/{slug}',
      path: {
        'slug': slug,
      },
    });
  }
}
