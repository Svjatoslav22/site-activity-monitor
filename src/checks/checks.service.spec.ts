import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import axios from 'axios';
import { Types } from 'mongoose';
import { ChecksService } from './checks.service';
import { Check } from './schemas/check.schema';
import { Monitor, MonitorDocument } from '../monitors/schemas/monitor.schema';

jest.mock('axios');
const axiosGetSpy = jest.spyOn(axios, 'get');

describe('ChecksService', () => {
  let service: ChecksService;
  const checkModel = {
    create: jest.fn(),
    find: jest.fn(),
  };
  const monitorModel = {
    findByIdAndUpdate: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ChecksService,
        {
          provide: getModelToken(Check.name),
          useValue: checkModel,
        },
        {
          provide: getModelToken(Monitor.name),
          useValue: monitorModel,
        },
      ],
    }).compile();

    service = module.get<ChecksService>(ChecksService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it.each([
    'http://localhost:3000',
    'http://127.0.0.1/admin',
    'http://169.254.169.254/latest/meta-data/',
    'http://192.168.1.1',
    'file:///etc/passwd',
  ])('блокує SSRF-адресу %s без HTTP-запиту', async (blockedUrl) => {
    const monitor = {
      _id: new Types.ObjectId(),
      url: blockedUrl,
      lastStatus: 'unknown',
    } as unknown as MonitorDocument;

    const result = await service.runCheck(monitor);

    expect(axiosGetSpy).not.toHaveBeenCalled();
    expect(result.status).toBe('down');
    expect(result.error).toBeTruthy();
  });

  it('блокує редірект на локальну адресу', async () => {
    axiosGetSpy.mockResolvedValueOnce({
      status: 302,
      headers: { location: 'http://127.0.0.1/internal' },
    });

    const monitor = {
      _id: new Types.ObjectId(),
      url: 'https://93.184.216.34/start',
      lastStatus: 'unknown',
    } as unknown as MonitorDocument;

    const result = await service.runCheck(monitor);

    expect(axiosGetSpy).toHaveBeenCalledTimes(1);
    expect(axiosGetSpy).toHaveBeenCalledWith(
      'https://93.184.216.34/start',
      expect.objectContaining({ maxRedirects: 0 }),
    );
    expect(result.status).toBe('down');
    expect(result.error).toContain('заборонені');
  });
});
