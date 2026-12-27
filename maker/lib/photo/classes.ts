/** What the letter reader can tell apart, in the order of its answers. The last answer is "not one whole letter". */
export const CLASSES = [
  ..."abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789",
  ...".,;:?!'\"()%-@$<>¡¿ªº€áéíóúüñÁÉÍÓÚÜÑ",
  ..."&#+=/*_[]{}\\|^~`£",
];
export const NOT_A_LETTER = CLASSES.length;
