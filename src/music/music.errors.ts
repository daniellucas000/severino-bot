export class ErroDeMusica extends Error {
  constructor(message: string) {
    super(message);

    this.name = ErroDeMusica.name;

    Object.setPrototypeOf(this, new.target.prototype);
  }
}
