import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { MonitorsService } from './monitors.service';
import { Monitor } from './schemas/monitor.schema';
import { SchedulerService } from '../scheduler/scheduler.service';
import { CreateMonitorDto } from './dto/create-monitor.dto';

describe('MonitorsService', () => {
  let service: MonitorsService;
  const monitorModel = {
    create: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    findOneAndUpdate: jest.fn(),
    findOneAndDelete: jest.fn(),
  };
  const schedulerService = {
    startMonitor: jest.fn(),
    stopMonitor: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MonitorsService,
        {
          provide: getModelToken(Monitor.name),
          useValue: monitorModel,
        },
        {
          provide: SchedulerService,
          useValue: schedulerService,
        },
      ],
    }).compile();

    service = module.get<MonitorsService>(MonitorsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('ігнорує зайві поля при створенні (захист від mass assignment)', async () => {
    const created = { _id: new Types.ObjectId(), isActive: true };
    monitorModel.create.mockResolvedValueOnce(created);

    await service.create('user-1', {
      name: '  Example  ',
      url: 'https://example.com',
      interval: 10,
      userId: 'attacker',
      lastStatus: 'up',
    } as unknown as CreateMonitorDto);

    expect(monitorModel.create).toHaveBeenCalledWith({
      userId: 'user-1',
      name: 'Example',
      url: 'https://example.com/',
      interval: 10,
      isActive: true,
    });
    expect(schedulerService.startMonitor).toHaveBeenCalledWith(created);
  });

  it('відхиляє некоректний інтервал та локальний URL', async () => {
    await expect(
      service.create('user-1', {
        name: 'Bad interval',
        url: 'https://example.com',
        interval: 0,
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.create('user-1', {
        name: 'Local',
        url: 'http://127.0.0.1:8080',
        interval: 5,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('викидає NotFoundException для невалідного ID або чужого монітора', async () => {
    await expect(service.findOne('not-an-id', 'user-1')).rejects.toThrow(
      NotFoundException,
    );

    const validId = new Types.ObjectId().toString();
    monitorModel.findOneAndUpdate.mockResolvedValueOnce(null);
    await expect(
      service.update(validId, 'user-1', { name: 'New' }),
    ).rejects.toThrow(NotFoundException);

    monitorModel.findOneAndDelete.mockResolvedValueOnce(null);
    await expect(service.remove(validId, 'user-1')).rejects.toThrow(
      NotFoundException,
    );
  });
});
