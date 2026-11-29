import text from '../tour/text.js?raw';
import effects from '../tour/effects.js?raw';
import geometry from '../tour/geometry.js?raw';
import timeline from './timeline.js?raw';
import renderer from './renderer.js?raw';
import player from './standalone-player.js?raw';
import { assembleAnimationRuntime } from './render-html.js';

// Raw sources retain the shared renderer's names when the app itself is minified.
export const animationRuntime = assembleAnimationRuntime([text, effects, geometry, timeline, renderer, player]);
