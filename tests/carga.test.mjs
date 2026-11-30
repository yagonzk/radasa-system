import { test } from 'node:test';
import assert from 'node:assert/strict';
import { palletPositions, jugProfile, JUG_HEIGHT, JUG_RADIUS } from '../client/src/components/patio3d/cargaGeometry.mjs';
test('pallet vazio não tem garrafões', () => assert.deepEqual(palletPositions(0, 3, 3), []));
test('pallet respeita quantidade e centraliza cada posição', () => {
 const p = palletPositions(6, 3, 2);
 assert.equal(p.length, 6);
 assert.ok(Math.abs(p.reduce((s,x)=>s+x[0],0)) < 1e-9);
 assert.ok(Math.abs(p.reduce((s,x)=>s+x[2],0)) < 1e-9);
 assert.equal(new Set(p.map(x=>x.join(','))).size,6);
});
test('não ultrapassa capacidade visual e rejeita entradas inválidas', () => {
 assert.equal(palletPositions(99,2,3).length,6);
 assert.equal(palletPositions(-1,2,3).length,0);
 assert.equal(palletPositions(NaN,2,3).length,0);
 assert.equal(palletPositions(1,0,3).length,0);
});
test('garrafão tem gargalo estreito e anéis de reforço', () => {
 assert.equal(jugProfile[0][1],0);
 assert.equal(Math.max(...jugProfile.map(p=>p[1])),JUG_HEIGHT);
 assert.equal(Math.max(...jugProfile.map(p=>p[0])),JUG_RADIUS);
 assert.ok(jugProfile.filter(p=>p[0]===JUG_RADIUS).length>=3);
 assert.ok(jugProfile.filter(p=>p[1]>JUG_HEIGHT*.9).every(p=>p[0]<JUG_RADIUS*.5));
});
