import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe, Logger } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

async function bootstrap() {
  const logger = new Logger('Bootstrap');

  try {
    const app = await NestFactory.create(AppModule);

    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.enableCors({
      origin: process.env.CORS_ORIGIN?.split(',') || ['http://localhost:3001'],
      credentials: true,
    });

    const config = new DocumentBuilder()
      .setTitle('AgencyCRM API')
      .setDescription('API del CRM interno con modulo de automatizacion SEO')
      .setVersion('1.0')
      .addBearerAuth()
      .build();

    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('docs', app, document);

    const port = process.env.PORT ?? 3000;
    await app.listen(port);
    logger.log('Backend corriendo en http://localhost:' + port + '/api');
    logger.log('Documentacion en http://localhost:' + port + '/docs');
  } catch (error) {
    logger.error('Error al arrancar la aplicacion', error);
    process.exit(1);
  }
}
bootstrap();