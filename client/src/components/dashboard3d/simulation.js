// Os lugares da maquete são fixos. A ocupação vem dos acertos.
export const trucks = [
  { bay: 1, x: -15.7, color: "#255ce1" },
  { bay: 2, x: -8.0, color: "#159f93" },
  { bay: 3, x: -.3, color: "#e5893e" },
  { bay: 4, x: 7.4, color: "#215fac" },
  { bay: 5, x: 15.1, color: "#168b92" },
];

export const dockName = bay => "Doca " + String(bay).padStart(2, "0");
