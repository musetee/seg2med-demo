import { test } from 'node:test';
import assert from 'node:assert/strict';
import { topOrientation } from '../src/viewer';

test('slice top is anterior on axial and superior on coronal and sagittal',()=>{
 assert.equal(topOrientation('axial',false),'A');
 assert.equal(topOrientation('coronal',false),'S');
 assert.equal(topOrientation('sagittal',false),'S');
});

test('3D viewer keeps its superior label',()=>{
 assert.equal(topOrientation('axial',true),'S');
});
