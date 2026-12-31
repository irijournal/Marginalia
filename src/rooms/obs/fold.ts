/** Topics are compared in small letters, but names of people and places keep their capitals when shown. */
const NAMES = /\b(england|english|france|french|india|indian|greek|greece|roman|rome|german|germany|london|america|american|victorian|shakespeare|homer|trojan|troy|hindi|urdu|sanskrit|christian|bible|european|europe|russia|russian|ireland|irish)\b/g;
export const poetFold = (t: string) => t.replace(NAMES, (m) => m[0].toUpperCase() + m.slice(1)).replace(/^./, (c) => c.toUpperCase());
