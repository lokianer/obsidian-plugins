/** Lets every pending read and promise of a stand-in app land (real timers). */
export const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
