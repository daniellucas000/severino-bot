export class MusicError extends Error {
  constructor(message: string) {
    super(message);
    this.name = MusicError.name;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}
