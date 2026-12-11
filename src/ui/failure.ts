// What to tell the user when planning a trip fails, and whether trying again could help.
import { HttpError } from '../services/http';
import { RouteError } from '../services/route';
import { PlaceNotFoundError, type TripInput } from '../trip';

export type Failure = {
  kind: 'error' | 'partial';
  text: string;
  /** True when the same trip could work next time (a failed request), false for bad input. */
  retryable: boolean;
};

export function describeFailure(err: unknown, input: Pick<TripInput, 'from' | 'to'>): Failure {
  if (err instanceof PlaceNotFoundError) {
    return {
      kind: 'partial',
      text: `Couldn't find "${err.place}". Try adding a city or country.`,
      retryable: false,
    };
  }
  if (err instanceof RouteError && err.kind === 'no-route') {
    return {
      kind: 'error',
      text: `Couldn't find a driving route between ${input.from} and ${input.to}. Check the places and try again.`,
      retryable: false,
    };
  }
  // HTTP 400 means the service rejected the request itself, so sending it again can't help.
  if (err instanceof HttpError && err.status === 400) {
    return {
      kind: 'error',
      text: `Couldn't plan a trip between ${input.from} and ${input.to}. Check the places and try again.`,
      retryable: false,
    };
  }
  if (err instanceof HttpError || err instanceof RouteError) {
    return {
      kind: 'error',
      text: 'The map or routing service is unavailable right now.',
      retryable: true,
    };
  }
  console.error(err);
  return { kind: 'error', text: 'Something went wrong.', retryable: true };
}
