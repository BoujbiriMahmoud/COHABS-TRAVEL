import type { Problem } from '../../src/features/travel/model.ts';

export class TravelError extends Error {
  readonly status: number;
  readonly code: string;
  readonly field?: Problem['field'];

  constructor(status: number, code: string, message: string, field?: Problem['field']) {
    super(message);
    this.status = status;
    this.code = code;
    this.field = field;
  }
}
