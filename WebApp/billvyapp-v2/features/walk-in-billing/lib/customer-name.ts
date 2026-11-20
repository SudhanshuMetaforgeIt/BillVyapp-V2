import { z } from 'zod';

const placeholderWords = new Set(['hey', 'hi', 'hello', 'go']);

// Compare complete words, not substrings: names such as Dikshit must remain valid.
// Folding accents and repeated letters also catches common attempts to disguise words.
const normalizeWord = (value: string) => value.normalize('NFKD')
  .replace(/\p{M}/gu, '').toLowerCase().replace(/(.)\1+/gu, '$1');

const vulgarWords = new Set([
  'fuck', 'fucker', 'fucking', 'fucked', 'motherfucker', 'motherfucking',
  'shit', 'shitty', 'bullshit', 'bitch', 'bitches', 'bastard', 'asshole',
  'arsehole', 'cunt', 'dick', 'cock', 'pussy', 'slut', 'whore',
  'chutiya', 'chutia', 'chutiye', 'chut', 'chuutiya', 'chutiyaa',
  'bhenchod', 'behenchod', 'bahenchod', 'benchod', 'bhainchod',
  'bhosdike', 'bhosdi', 'bhosdiwala', 'bhosadike', 'bhosadi',
  'madarchod', 'maderchod', 'madar', 'gandu', 'gaand', 'gand',
].map(normalizeWord));

function containsVulgarWord(value: string): boolean {
  const words = value.split(/[ '\u2019-]+/u).map(normalizeWord);
  // Check joined adjacent words too, so "f u c k" and "madar chod" cannot bypass validation.
  return words.some((_, start) => {
    let joined = '';
    for (let end = start; end < words.length; end++) {
      joined += words[end];
      if (vulgarWords.has(normalizeWord(joined))) return true;
    }
    return false;
  });
}

export const customerNameSchema = z.string().trim()
  .min(1, 'Enter a customer name.')
  .regex(/^[\p{L}\p{M}]+(?:[ '\u2019-][\p{L}\p{M}]+)*$/u,
    'Use letters only, with spaces, apostrophes or hyphens between names. Numbers are not allowed.')
  .refine(value => !value.split(/[ '\u2019-]+/u).some(word => placeholderWords.has(word.toLowerCase())),
    'Enter a real customer name. Words such as hey, hi, hello and go are not allowed.')
  .refine(value => !containsVulgarWord(value),
    'Vulgar or abusive words are not allowed in customer names.');
