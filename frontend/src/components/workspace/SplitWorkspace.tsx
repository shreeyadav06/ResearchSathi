import React from "react";
import { OverleafWorkspace } from "../latex/OverleafWorkspace";

export const SplitWorkspace: React.FC = () => {
  return (
    <div style={{ width: "100%", height: "100%", overflow: "hidden" }}>
      <OverleafWorkspace />
    </div>
  );
};
