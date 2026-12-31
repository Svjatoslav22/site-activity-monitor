import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { TelegramService } from './telegram.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';

@Controller('telegram')
@UseGuards(JwtAuthGuard)
export class TelegramController {
  constructor(private readonly telegramService: TelegramService) {}

  @Get('status')
  getStatus(@CurrentUser() user: { userId: string }) {
    return this.telegramService.getStatus(user.userId);
  }

  @Post('test')
  sendTest(@CurrentUser() user: { userId: string }) {
    return this.telegramService.sendTestMessage(user.userId);
  }

  @Post('connect')
  connect(
    @CurrentUser() user: { userId: string },
    @Body('chatId') chatId: string,
  ) {
    return this.telegramService.connectChatId(user.userId, chatId);
  }

  @Post('disconnect')
  disconnect(@CurrentUser() user: { userId: string }) {
    return this.telegramService.disconnectUser(user.userId);
  }
}
