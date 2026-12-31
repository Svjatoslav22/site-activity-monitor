import { GUARDS_METADATA } from '@nestjs/common/constants';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { TelegramController } from './telegram.controller';
import { TelegramService } from './telegram.service';

describe('TelegramController', () => {
  const getStatusMock = jest.fn();
  const telegramService = {
    getStatus: getStatusMock,
    sendTestMessage: jest.fn(),
    connectChatId: jest.fn(),
    disconnectUser: jest.fn(),
  } as unknown as TelegramService;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('захищає весь контролер через JwtAuthGuard', () => {
    const guards = Reflect.getMetadata(GUARDS_METADATA, TelegramController) as
      unknown[] | undefined;
    expect(guards).toContain(JwtAuthGuard);
  });

  it('передає userId поточного авторизованого користувача у getStatus', async () => {
    getStatusMock.mockResolvedValueOnce({ connected: false });
    const controller = new TelegramController(telegramService);
    await controller.getStatus({ userId: 'user-123' });

    expect(getStatusMock).toHaveBeenCalledWith('user-123');
  });
});
