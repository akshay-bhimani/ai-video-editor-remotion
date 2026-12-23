import React from "react";
import { Composition, Folder } from "remotion";
import { PROJECTS } from "./generated/projects";
import { FPS, H, W, f } from "./kit/time";
import { withReel } from "./kit/reel";

// Every file in src/projects/<client>/<reel>.tsx becomes a composition "<client>--<reel>".
const byClient = PROJECTS.reduce<Record<string, typeof PROJECTS>>((acc, p) => {
  (acc[p.client] ||= []).push(p);
  return acc;
}, {});

export const Root: React.FC = () => (
  <>
    {Object.entries(byClient).map(([client, list]) => (
      <Folder key={client} name={client}>
        {list.map((p) => (
          <Composition
            key={p.reel}
            id={`${p.client}--${p.reel}`}
            component={withReel(p.client, p.reel, p.def)}
            durationInFrames={f(p.def.duration)}
            fps={FPS}
            width={W}
            height={H}
            defaultProps={{ noMusic: false, showSafeZone: false }}
          />
        ))}
      </Folder>
    ))}
  </>
);
