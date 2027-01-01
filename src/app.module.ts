import { ServeStaticModule } from '@nestjs/serve-static';
import { join } from 'path';

import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ConfigModule, ConfigService } from '@nestjs/config'; // 👈 Додали модуль для .env
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { MonitorsModule } from './monitors/monitors.module';
import { ChecksModule } from './checks/checks.module';
import { SchedulerModule } from './scheduler/scheduler.module';
import { ScheduleModule } from '@nestjs/schedule';
import { UsersModule } from './users/users.module';
import { TelegramModule } from './telegram/telegram.module';
import { AuthModule } from './auth/auth.module';
import { AiModule } from './ai/ai.module';
@Module({
  imports: [
    ServeStaticModule.forRoot({
      rootPath: join(__dirname, '..', 'client'), // Вказуємо на папку public
      exclude: ['/api/*path'],
    }),
    ConfigModule.forRoot({
      isGlobal: true, // 👈 Робимо модуль доступним глобально
      validate: (env: Record<string, unknown>) => {
        const missing = ['DB_URL', 'JWT_SECRET'].filter((key) => {
          const val = env[key];
          return typeof val !== 'string' || val.trim().length === 0;
        });

        if (missing.length > 0) {
          throw new Error(
            `Відсутні обов'язкові змінні оточення: ${missing.join(', ')}. Задайте їх у .env (локально) або в Environment Variables (Render).`,
          );
        }

        return env;
      },
    }),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        uri: configService.getOrThrow<string>('DB_URL'),
      }),
    }),

    MonitorsModule,

    ChecksModule,

    SchedulerModule, // 👈 Додали MonitorsModule
    ScheduleModule.forRoot(),
    UsersModule,
    AuthModule,
    AiModule,
    TelegramModule, // 👈 Додали TelegramModule для роботи з Telegram ботом
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
