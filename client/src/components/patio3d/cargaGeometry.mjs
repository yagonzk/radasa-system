// Dimensões ilustrativas em metros; ajuste à escala da cena existente.
export const JUG_HEIGHT = .49;
export const JUG_RADIUS = .14;
export const jugProfile = [
 [0,0],[.083,0],[.108,.008],[.124,.02],[.135,.038],[.14,.056],
 [.14,.071],[.131,.085],[.129,.106],[.14,.12],[.14,.137],
 [.13,.151],[.129,.244],[.14,.259],[.14,.276],[.13,.29],
 [.129,.321],[.14,.338],[.14,.355],[.134,.367],[.119,.385],
 [.091,.403],[.057,.42],[.035,.435],[.032,.448],[.037,.455],
 [.037,.465],[.032,.47],[.037,.477],[.037,.49],[.027,.49],
 [.027,.477],[0,.477]
];
export function palletPositions(count, columns=3, rows=3) {
 if (![count,columns,rows].every(Number.isFinite) || !Number.isInteger(columns) || !Number.isInteger(rows) || columns<1 || rows<1 || columns>20 || rows>20) return [];
 const n=Math.min(columns*rows,Math.max(0,Math.floor(count)));
 const spacing=JUG_RADIUS*2+.025;
 return Array.from({length:n},(_,i)=>[(i%columns-(columns-1)/2)*spacing,.095,(Math.floor(i/columns)-(rows-1)/2)*spacing]);
}
