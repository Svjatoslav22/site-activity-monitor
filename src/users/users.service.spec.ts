import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { UsersService } from './users.service';
import { User } from './schemas/user.schema';
import { UpdateProfileDto } from './dto/update-profile.dto';

describe('UsersService', () => {
  let service: UsersService;
  const userModel = {
    findById: jest.fn(),
    findByIdAndUpdate: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: getModelToken(User.name),
          useValue: userModel,
        },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('updateProfile зберігає лише дозволені поля', async () => {
    await service.updateProfile('user-1', {
      name: '  Олена  ',
      notifyOnDown: false,
      notifyOnRecovery: true,
      email: 'hack@example.com',
      telegramChatId: '999999',
      password: 'hacked',
    } as UpdateProfileDto);

    expect(userModel.findByIdAndUpdate).toHaveBeenCalledWith(
      'user-1',
      {
        name: 'Олена',
        notifyOnDown: false,
        notifyOnRecovery: true,
      },
      { new: true },
    );
  });
});
