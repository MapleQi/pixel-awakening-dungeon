import React from 'react';
import { GameBridge } from '../gameBridge';

interface Props {
  bridge: GameBridge;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'crest';
  alt?: string;
  className?: string;
}

/**
 * Renders a crisp nearest-neighbor pixel UI sprite from the single Vite-hashed academy atlas.
 * Replaces all raw system emojis across the entire UI.
 */
export const PxIcon: React.FC<Props> = ({ bridge, name, size = 'sm', alt = '', className = '' }) => (
  <img
    src={bridge.renderer.assets.getIconUrl(name)}
    alt={alt}
    className={`px-ui-icon ${size} ${className}`.trim()}
    draggable={false}
  />
);
