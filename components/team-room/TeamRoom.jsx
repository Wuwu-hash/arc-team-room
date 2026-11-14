'use client';
// React wrapper for team-room.js
//   <TeamRoom firmName={firmName} tier={tier} seated={1} className="h-full w-full" />
// tier: 0 Just me · 1 2–4 · 2 5–10 · 3 11+
import { useEffect, useRef } from 'react';
import { createTeamRoom } from './team-room.js';

export default function TeamRoom({ firmName = '', tier = 1, seated = 1, logo = null, showSign = true, fontFamily, zoom = 1, shift = 0, modelsUrl = '/models/arc-room/', className, style }) {
  const el = useRef(null);
  const room = useRef(null);

  // mount once
  useEffect(() => {
    room.current = createTeamRoom(el.current, { modelsUrl, firmName, tier, seated, logo, sign: showSign, zoom, shift, ...(fontFamily && { fontFamily }) });
    return () => { room.current?.destroy(); room.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelsUrl]);

  // live updates
  useEffect(() => { room.current?.setFirmName(firmName); }, [firmName]);
  useEffect(() => { room.current?.setTier(tier); }, [tier]);
  useEffect(() => { room.current?.setSeated(seated); }, [seated]);
  useEffect(() => { room.current?.setLogo(logo); }, [logo]);
  useEffect(() => { room.current?.setSign(showSign); }, [showSign]);
  useEffect(() => { room.current?.setZoom(zoom); }, [zoom]);
  useEffect(() => { room.current?.setShift(shift); }, [shift]);

  return <div ref={el} className={className} style={{ position: 'relative', ...style }} />;
}
