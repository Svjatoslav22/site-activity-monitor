import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { AiService } from './ai.service';

jest.mock('axios');
const axiosPostSpy = jest.spyOn(axios, 'post');

describe('AiService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('повертає резервний звіт без запиту до OpenRouter, якщо ключ відсутній', async () => {
    const config = {
      get: jest.fn().mockReturnValue(undefined),
    } as unknown as ConfigService;
    const service = new AiService(config);

    const result = await service.generate('Дані моніторингу: все стабільно');

    expect(axiosPostSpy).not.toHaveBeenCalled();
    expect(result).toContain('Загальний стан');
  });

  it('викликає OpenRouter з ключем із ConfigService', async () => {
    axiosPostSpy.mockResolvedValueOnce({
      data: { choices: [{ message: { content: 'Тестова відповідь' } }] },
    });
    const config = {
      get: jest.fn((key: string) =>
        key === 'OPENROUTER_API_KEY' ? 'test-key' : 'openai/gpt-4o-mini',
      ),
    } as unknown as ConfigService;
    const service = new AiService(config);

    const result = await service.generate('Проаналізуй сайт');

    expect(axiosPostSpy).toHaveBeenCalledTimes(1);
    const [, , requestConfig] = axiosPostSpy.mock.calls[0];
    expect(requestConfig?.headers).toMatchObject({
      Authorization: 'Bearer test-key',
    });
    expect(result).toBe('Тестова відповідь');
  });
});
