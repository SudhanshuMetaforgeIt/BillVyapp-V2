import { describe, expect, it } from 'vitest';
import { customerNameSchema } from './customer-name';

describe('Walk-in customer names', () => {
  it.each(['123', 'Rahul123', 'Rahul 2', '१२३', '', '   ', 'hey', ' HI ', 'Hello', 'go', 'Hey Kumar', 'Rahul hi', 'hi-go', 'Rahul@'])('rejects %s', value => {
    expect(customerNameSchema.safeParse(value).success).toBe(false);
  });

  it.each(['Rahul', 'Sharma', 'Shiv', 'Gopal', 'गोपाल', 'José', 'Jose\u0301', "O'Connor", 'Anne-Marie', 'Mary Jane', 'Li', 'Dikshit', 'Harshit', 'Cassidy', 'Scunthorpe'])('accepts %s', value => {
    expect(customerNameSchema.parse(value)).toBe(value);
  });

  it.each(['fuck', 'FUCK', 'fuuuck', 'fück', 'f u c k', 'f-u-c-k', "f'u'c'k", 'Rahul asshole',
    'shit Sharma', 'bitch', 'mother fucker', 'chutiya', 'CHUTIYAAA', 'behenchod', 'madar chod',
    'bhosdike', 'gandu', 'lawda', 'randi', 'चूतिया', 'मादरचोद', 'बहनचोद', 'गांडू', 'रंडी'])('rejects abusive name %s', value => {
    expect(customerNameSchema.safeParse(value).success).toBe(false);
  });

  it('trims surrounding whitespace', () => {
    expect(customerNameSchema.parse(' Rahul ')).toBe('Rahul');
  });
});
