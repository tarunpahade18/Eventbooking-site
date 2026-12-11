import { INestApplication, ValidationPipe } from '@nestjs/common';

/** Shared HTTP configuration used by the server entry point and the e2e tests. */
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
}
