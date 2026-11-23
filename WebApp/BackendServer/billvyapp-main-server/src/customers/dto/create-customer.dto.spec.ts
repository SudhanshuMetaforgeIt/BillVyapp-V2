import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateCustomerDto } from './create-customer.dto';
import { CreateUserDto } from '../../users/dto/create-user.dto';

describe('Optional customer email', () => {
  const base = { firstName: 'Riya', lastName: 'Kapoor', phone: '9876543210', gender: 'FEMALE' };
  it.each([undefined, null, '', '   '])('allows missing email %s', async email => {
    const dto = plainToInstance(CreateCustomerDto, { ...base, email });
    expect(await validate(dto)).toHaveLength(0);
    expect(dto.email ?? null).toBeNull();
  });
  it('normalizes a supplied address', async () => {
    const dto = plainToInstance(CreateCustomerDto, { ...base, email: ' RIYA@EXAMPLE.COM ' });
    expect(await validate(dto)).toHaveLength(0);
    expect(dto.email).toBe('riya@example.com');
  });
  it.each(['invalid', 123, false])('rejects invalid supplied email %s', async email => {
    expect((await validate(plainToInstance(CreateCustomerDto, { ...base, email }))).some(e => e.property === 'email')).toBe(true);
  });
  it('still requires an email for platform user creation', async () => {
    expect((await validate(plainToInstance(CreateUserDto, base))).some(e => e.property === 'email')).toBe(true);
  });
});
