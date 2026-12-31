/** UH "Luv Ya Blue" throwback / Columbia blue */
export const UH_COUGAR_BLUE = '#75B2DD';

/** UH scarlet + electric complement for light-mode surfaces */
export const UH_SCARLET = '#C8102E';
export const ELECTRIC_RED = '#FF4D6D';

/** Light mode — electric red canvas + neutral gray glass surfaces */
export const electricSurfaces = {
  bg: '#FFF0F4',
  bg2: '#FFE4EB',
  cream: '#FFF5F8',
  atmosphereWash: '#FFF0F4',
  card: 'rgba(255, 255, 255, 0.84)',
  card2: 'rgba(248, 250, 252, 0.80)',
  field: 'rgba(241, 243, 247, 0.90)',
  field2: 'rgba(233, 236, 241, 0.86)',
  softRed: '#FFC9D8',
  softGray: '#E4E7EC',
  tabBar: 'rgba(255, 240, 245, 0.76)',
} as const;

/** Dark mode — neutral gray accent fills */
export const darkGraySurfaces = {
  softGray: '#3A3D48',
} as const;

export const brandBorders = {
  cream: {
    border: 'rgba(117, 178, 221, 0.58)',
    border2: 'rgba(117, 178, 221, 0.78)',
  },
  dark: {
    border: 'rgba(117, 178, 221, 0.42)',
    border2: 'rgba(117, 178, 221, 0.58)',
  },
} as const;
