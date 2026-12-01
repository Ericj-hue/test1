import type { ImageSourcePropType } from 'react-native';

import type { BallId } from '@/engine';

export const BALL_IMAGES: Record<BallId | 'cue', ImageSourcePropType> = {
  red: require('../../../assets/render/ball-red.png'),
  yellow: require('../../../assets/render/ball-yellow.png'),
  green: require('../../../assets/render/ball-green.png'),
  brown: require('../../../assets/render/ball-brown.png'),
  blue: require('../../../assets/render/ball-blue.png'),
  pink: require('../../../assets/render/ball-pink.png'),
  black: require('../../../assets/render/ball-black.png'),
  cue: require('../../../assets/render/ball-cue.png'),
};
