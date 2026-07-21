import fonts from './fonts.generated.json';
import packages from './acknowledgements.generated.json';

export type Acknowledgement = {
  name: string;
  usedFor?: string;
  license: string;
  text: string | null;
};

export const fontAcknowledgements: Acknowledgement[] = fonts;

export const packageAcknowledgements: Acknowledgement[] = (
  packages as { name: string; version: string; license: string; text: string | null }[]
).map((pkg) => ({
  name: pkg.name,
  usedFor: pkg.version ? `v${pkg.version}` : undefined,
  license: pkg.license,
  text: pkg.text,
}));
