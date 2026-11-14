import React from 'react';

/**
 * Logo officiel « Event Pro International ».
 *  - variant="dark"  : logo noir, pour fonds clairs (barre de navigation, pages de connexion)
 *  - variant="light" : logo blanc, pour fonds sombres (pied de page, menus sombres)
 * Les fichiers sont dans frontend/public : logo-black.png et logo-white.png
 */
export default function Logo({ variant = 'dark', height = 40, style }) {
  const file = variant === 'light' ? 'logo-white.png' : 'logo-black.png';
  return (
    <img
      src={`${process.env.PUBLIC_URL || ''}/${file}`}
      alt="Event Pro International"
      height={height}
      style={{ height, width: 'auto', display: 'block', ...style }}
    />
  );
}