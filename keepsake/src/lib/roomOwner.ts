/** "Ana’s", or "Your" while the name is still the default. */
export const roomOwner = (name: string) => (!name.trim() || name.trim() === 'You' ? 'Your' : `${name}’s`);
