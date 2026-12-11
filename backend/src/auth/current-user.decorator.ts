import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { PublicUser } from '../users/user.model';

export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext): PublicUser => {
  return context.switchToHttp().getRequest<Request & { user: PublicUser }>().user;
});
