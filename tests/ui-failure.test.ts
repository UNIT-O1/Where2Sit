import { afterEach, describe, expect, test, vi } from 'vitest';
import { HttpError } from '../src/services/http';
import { RouteError } from '../src/services/route';
import { PlaceNotFoundError } from '../src/trip';
import { describeFailure } from '../src/ui/failure';

const trip = { from: 'Madrid', to: 'Zaragoza' };

afterEach(() => vi.restoreAllMocks());

describe('describeFailure', () => {
  test('an unknown place is a partial result: bad input, no retry', () => {
    const f = describeFailure(new PlaceNotFoundError('Atlantis'), trip);
    expect(f).toMatchObject({ kind: 'partial', retryable: false });
    expect(f.text).toContain('Atlantis');
  });

  test('no driving route names both places and offers no retry', () => {
    const f = describeFailure(new RouteError('no-route', 'x'), trip);
    expect(f).toMatchObject({ kind: 'error', retryable: false });
    expect(f.text).toContain('Madrid');
    expect(f.text).toContain('Zaragoza');
  });

  test('a failed request or a malformed routing reply can be retried', () => {
    expect(describeFailure(new HttpError('timeout', 'x'), trip)).toMatchObject({
      kind: 'error',
      retryable: true,
    });
    expect(describeFailure(new RouteError('bad-response', 'x'), trip)).toMatchObject({
      kind: 'error',
      retryable: true,
    });
  });

  test('a request the service rejects (HTTP 400) is bad input, not an outage', () => {
    const f = describeFailure(new HttpError('status', 'x', 400, { code: 'InvalidUrl' }), trip);
    expect(f).toMatchObject({ kind: 'error', retryable: false });
    expect(f.text).toContain('Madrid');
  });

  test('anything else is logged and shown as a generic, retryable error', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const boom = new TypeError('boom');
    expect(describeFailure(boom, trip)).toEqual({
      kind: 'error',
      text: 'Something went wrong.',
      retryable: true,
    });
    expect(log).toHaveBeenCalledWith(boom);
  });
});
