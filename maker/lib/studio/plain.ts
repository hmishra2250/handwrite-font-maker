/** Word, PDF files and web pages bring line breaks, joined letters such as "ﬁ" and hidden signs of their own. */
export const plain = (text: string) => text.replace(/\r\n?|[\v\f\u2028\u2029]/g, "\n").replace(/[\ufb00-\ufb06]/g, (c) => c.normalize("NFKC")).replace(/[\u00ad\u200b\u2060\ufe0e\ufe0f\ufeff]/g, "");
