/**
 * Commercial and traffic routes, approved by the GM in stage 3. Pure data, editable.
 * Routes are traffic lanes, not fixed trajectories: in real space each ship flies its own burn.
 * from / to: a body id or a site id. traffic: 3 heavy, 2 medium, 1 light.
 */
export const ROUTES = [
  { from: "earth", to: "luna-one", traffic: 3, why: "Luna One is the Earth–Mars transport hub" },
  { from: "luna-one", to: "mars-central-station", traffic: 3, why: "Main Earth–Mars passenger line" },
  { from: "andromeda-station", to: "dsc-mars-orbit-base", traffic: 2, why: "The cell's link with Earth" },
  { from: "mars-central-station", to: "port-ceres", traffic: 3, why: "Mars supplies the Belt" },
  { from: "port-ceres", to: "jupiter-ganymede", traffic: 2, why: "Research and supply for Jupiter" },
  { from: "jupiter-ganymede", to: "rings-manufacturing", traffic: 2, why: "Shift workers and cargo for Saturn" },
  { from: "earth", to: "helious-habitat", traffic: 2, why: "Megalopolis and media studios" },
  { from: "helious-habitat", to: "mars-central-station", traffic: 2, why: "Habitat between the two worlds" },
  { from: "earth", to: "arcadian-habitat", traffic: 2, why: "Cultural tourism" },
  { from: "earth", to: "odyssey-yards", traffic: 2, why: "Freight for the generation ships" },
  { from: "earth", to: "helios-habitat", traffic: 1, why: "Venus traffic web" },
  { from: "earth", to: "perihelion-lab-nine", traffic: 1, why: "Restricted DSC line" },
  { from: "port-ceres", to: "void-monastery", traffic: 1, why: "Pilgrims" },
  { from: "earth", to: "rings-tourist", traffic: 1, why: "Adventure tourism" }
];
