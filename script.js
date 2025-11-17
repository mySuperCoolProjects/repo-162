'use strict';

/* cubes25 is tiresome because animation never stops.
I make a new version which rests for a few seconds when all polygons have been drawn,
and then begins back with same drawing but different colors
*/

window.addEventListener('load', function () {
  const nbpF = 100; // number of loops per frame
  const pauseDuration = 3000; // in milliseconds

  let monochrome = true;
  let angle0 = (0 / 180) * Math.PI;
  let angle1 = (120 / 180) * Math.PI;
  let lSide0 = 40;
  let lSide1 = 40;
  let xSide0 = lSide0 * Math.cos(angle0);
  let ySide0 = lSide0 * Math.sin(angle0);
  let xSide1 = lSide1 * Math.cos(angle1);
  let ySide1 = lSide1 * Math.sin(angle1);

  let canv, ctx; // canvas and context : global variables (I know :( )
  let maxx, maxy; // canvas sizes (in pixels)
  let offs0, offs1;
  let grid; // array of parallelograms
  let gridMin, gridMax;
  let tbLoops; // array of polygons
  let tbPolys; // array of orthogonified polygons

  // for animation
  let click;
  let idAnim;
  let prevTStamp; // for frame duration measurement
  let lDiag;
  let dShrink; // variation of shrink at every step
  let anims, animsOn, idxAnim, topPause;
  let globHue = 0;

  /*	============================================================================
	This is based upon Johannes Baagoe's carefully designed and efficient hash
	function for use with JavaScript.  It has a proven "avalanche" effect such
	that every bit of the input affects every bit of the output 50% of the time,
	which is good.	See: http://baagoe.com/en/RandomMusings/hash/avalanche.xhtml
	============================================================================
*/
  /*
function Mash() {
	var n = 0xefc8249d;
	var mash = function(data) {
		if ( data ) {
			data = data.toString();
			for (var i = 0; i < data.length; i++) {
				n += data.charCodeAt(i);
				var h = 0.02519603282416938 * n;
				n = h >>> 0;
				h -= n;
				h *= n;
				n = h >>> 0;
				h -= n;
				n += h * 0x100000000; // 2^32
			}
			return (n >>> 0) * 2.3283064365386963e-10; // 2^-32
		} else n = 0xefc8249d;
	};
  return mash;
}

  const mrandom = (function () {
    let mash = Mash(); return () => mash(1);
  })();// Math.random;
*/
  // shortcuts for Math.…

  const mrandom = Math.random;
  const mfloor = Math.floor;
  const mround = Math.round;
  const mceil = Math.ceil;
  const mabs = Math.abs;
  const mmin = Math.min;
  const mmax = Math.max;

  const mPI = Math.PI;
  const mPIS2 = Math.PI / 2;
  const m2PI = Math.PI * 2;
  const msin = Math.sin;
  const mcos = Math.cos;
  const matan2 = Math.atan2;

  const mhypot = Math.hypot;
  const msqrt = Math.sqrt;

  const rac3 = msqrt(3);
  const rac3s2 = rac3 / 2;
  const mPIS3 = Math.PI / 3;

  //-----------------------------------------------------------------------------
  // miscellaneous functions
  //-----------------------------------------------------------------------------

  function alea(min, max) {
    // random number [min..max[ . If no max is provided, [0..min[

    if (typeof max == 'undefined') return min * mrandom();
    return min + (max - min) * mrandom();
  }

  // - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -

  function intAlea(min, max) {
    // random integer number [min..max[ . If no max is provided, [0..min[

    if (typeof max == 'undefined') {
      max = min;
      min = 0;
    }
    return mfloor(min + (max - min) * mrandom());
  } // intAlea

  // - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -
  /* returns intermediate point between p0 and p1,
  alpha = 0 will return p0, alpha = 1 will return p1
  values of alpha outside [0,1] may be used to compute points outside the p0-p1 segment
*/
  function intermediate(p0, p1, alpha) {
    return [
      (1 - alpha) * p0[0] + alpha * p1[0],
      (1 - alpha) * p0[1] + alpha * p1[1]
    ];
  } // function intermediate

  // - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -
  function distance(p0, p1) {
    /* distance between points */

    return mhypot(p0[0] - p1[0], p0[1] - p1[1]);
  } // function distance

  // - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -

  function randomElement(array) {
    return array[intAlea(array.length)];
  } // randomElement

  // - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -

  function removeElement(array, element) {
    let idx = array.indexOf(element);
    if (idx == -1) throw 'Bug ! indexOf -1 in removeElement';
    array.splice(idx, 1);
  } // removeElement

  // - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -
  function arrayShuffle(array) {
    /* randomly changes the order of items in an array
   only the order is modified, not the elements
*/
    let k1, temp;
    for (let k = array.length - 1; k >= 1; --k) {
      k1 = intAlea(0, k + 1);
      temp = array[k];
      array[k] = array[k1];
      array[k1] = temp;
    } // for k
    return array;
  } // arrayShuffle

  //-----------------------------------------------------------------------------
  function clonePoint(p) {
    return [p[0], p[1]];
  }

  //-----------------------------------------------------------------------------

  function screenCoordinates(p) {
    let xecr = (p[0] + offs0) * xSide0 + (p[1] + offs1) * xSide1;
    let yecr = (p[0] + offs0) * ySide0 + (p[1] + offs1) * ySide1;

    return [xecr, yecr];
  } // screenCoordinates

  //-----------------------------------------------------------------------------
  function completeTriangle(kx, ky, constraint, arIndices) {
    /* returns false (nothing to do) if no new 'o' constraint is added
returns side (or diagonal) number if new 'o' constraint
  meaning new polygon to be created (if not at grid limits)*/

    let c = [
      constraint[arIndices[0]],
      constraint[arIndices[1]],
      constraint[arIndices[2]]
    ];

    let idxo = c.indexOf('o');
    if (idxo != -1) {
      // one side 'opened': coerce others to 'closed'
      constraint[arIndices[0]] = constraint[arIndices[0]] || 'c';
      constraint[arIndices[1]] = constraint[arIndices[1]] || 'c';
      constraint[arIndices[2]] = constraint[arIndices[2]] || 'c';
      return false; // no new polygon
    }
    /* no side constrained to 'opened' yet. We want one. Make a list of
unconstrained sides */

    let freeSides = [];
    if (!constraint[arIndices[0]]) freeSides.push(arIndices[0]);
    if (!constraint[arIndices[1]]) freeSides.push(arIndices[1]);
    if (!constraint[arIndices[2]]) freeSides.push(arIndices[2]);
    let chosen = randomElement(freeSides);
    constraint[arIndices[0]] = 'c';
    constraint[arIndices[1]] = 'c';
    constraint[arIndices[2]] = 'c';
    constraint[chosen] = 'o';
    switch (chosen) {
      case 0:
        addParallelogram(kx + 1, ky, 0);
        break;
      case 1:
        addParallelogram(kx, ky + 1, 2);
        break;
      case 2:
        addParallelogram(kx, ky, 0);
        break;
      case 3:
        addParallelogram(kx, ky, 2);
        break;
      case 4:
        addParallelogram(kx, ky, 1);
        break;
    }
    return chosen;
  } // completeTriangle

  //-----------------------------------------------------------------------------
  function inGrid(kx, ky) {
    if (gridMin[ky] === undefined) return false;
    if (kx < gridMin[ky]) return false;
    if (kx > gridMax[ky]) return false;
    return true;
  }

  //-----------------------------------------------------------------------------
  function addParallelogram(kx, ky, cat) {
    /* add a parallelogram to grid, having a vertex in (kx, ky) and category (0..2) given by cat

The parallelogram is not created if it has a vertex out of the bounds 
category :
          .__      .__       ./|
     0 : /__/  1 : |__|  2 : |/

*/

    if (!inGrid(kx, ky)) return;
    if (cat == 0 && !inGrid(kx - 1, ky)) return;
    if (cat == 2 && !inGrid(kx, ky - 1)) return;

    let paral = { kx: kx, ky: ky, category: cat };
    let v = [[kx, ky]];

    let vy = ky + [0, 0, -1][cat];
    v[1] = [kx + 1, vy];

    let vx = kx + [0, 1, 1][cat];
    vy = ky + [1, 1, 0][cat];
    v[2] = [vx, vy];

    vx = kx + [-1, 0, 0][cat];
    v[3] = [vx, ky + 1];

    paral.vertices = v;
    if (!grid[ky]) grid[ky] = [];
    grid[ky][kx] = paral;
  } // addParallelogram

  //-----------------------------------------------------------------------------

  /* returns the parallelogram at vertex (kx, ky)
returns false if no parallelogram
notice : does NOT return all the parallelograms that have one vertex at this
place, but the only one (if any) which has its vertex 0 at this place.
*/

  function returnParallelogram(kx, ky) {
    if (!grid[ky]) return false;
    return grid[ky][kx] || false;
  } // returnParallelogram(kx, ky)

  //-----------------------------------------------------------------------------

  /* finds neighbour of given parallelogram at given side
returns false if no neighbour */
  /* long, but easy */

  function findNeighbour(paral, side) {
    let categ = paral.category;
    let kx = paral.kx;
    let ky = paral.ky;
    let parN; // neighbour (potentially)

    switch (side) {
      case 0:
        if (categ == 0 || categ == 1) {
          parN = returnParallelogram(kx, ky - 1);
          if (parN && parN.category == 1) return parN; // found !
          parN = returnParallelogram(kx + 1, ky - 1);
          if (parN && parN.category == 0) return parN; // found !
          return false; // no other possibility
        }
        // so cat = 2
        parN = returnParallelogram(kx, ky - 1);
        if (parN && (parN.category == 2 || parN.category == 0)) return parN; // found !
        return false; // no other possibility

      case 1:
        if (categ == 0) {
          parN = returnParallelogram(kx + 1, ky);
          if (parN && parN.category == 0) return parN; // found !
          parN = returnParallelogram(kx, ky + 1);
          if (parN && parN.category == 2) return parN; // found !
          return false;
        }
        if (categ == 1) {
          parN = returnParallelogram(kx + 1, ky);
          if (parN && (parN.category == 1 || parN.category == 2)) return parN; // found !
          return false;
        }
        parN = returnParallelogram(kx + 1, ky - 1);
        if (parN && (parN.category == 1 || parN.category == 2)) return parN; // found !
        return false;

      case 2:
        if (categ == 0) {
          parN = returnParallelogram(kx - 1, ky + 1);
          if (parN && (parN.category == 0 || parN.category == 1)) return parN; // found !
          return false;
        }
        if (categ == 1) {
          parN = returnParallelogram(kx, ky + 1);
          if (parN && (parN.category == 0 || parN.category == 1)) return parN; // found !
          return false;
        }
        parN = returnParallelogram(kx + 1, ky);
        if (parN && parN.category == 0) return parN; // found !
        parN = returnParallelogram(kx, ky + 1);
        if (parN && parN.category == 2) return parN; // found !
        return false;

      case 3:
        if (categ == 0) {
          parN = returnParallelogram(kx - 1, ky);
          if (parN && (parN.category == 0 || parN.category == 2)) return parN; // found !
          return false;
        }
        if (categ == 1) {
          parN = returnParallelogram(kx - 1, ky);
          if (parN && parN.category == 1) return parN; // found !
          parN = returnParallelogram(kx - 1, ky + 1);
          if (parN && parN.category == 2) return parN; // found !
          return false;
        }
        parN = returnParallelogram(kx - 1, ky + 1);
        if (parN && parN.category == 2) return parN; // found !
        parN = returnParallelogram(kx - 1, ky);
        if (parN && parN.category == 1) return parN; // found !
        return false;
    } // switch (side)
  } // findNeighbour

  //-----------------------------------------------------------------------------

  function createGrid() {
    /* in the side0-side1 system, the grid is made of squares, though they are not displayed as such on the screen.
Each square is divided into 2 triangles by a SW-NE diagonal
  Parallelograms (square or not)  are created by removing one line (square side
or diagonal) between two triangles.
  So, every triangle in the original grid MUST keep two sides closed ('c' constraint)
and one opened ('o' constraint). The constraint are propagated from one triangle
to its neighbour through the shared side.
Sides of squares are numbered : 0: E, 1: S, 2: W, 3: N, 4: diagonal
Caution : the grid array is not fully populated, only elements gridMin[line] to
gridMax[line] do exist.
*/
    let line, linePre;

    grid = [];
    linePre = []; // no preceeding line

    gridMin.forEach((lgrid, ky) => {
      line = [];
      for (let kx = gridMin[ky]; kx <= gridMax[ky]; ++kx) {
        line[kx] = []; // no constraints a priori
        // NW triangle
        if (kx > gridMin[ky]) line[kx][2] = line[kx - 1][0];
        if (linePre[kx]) line[kx][3] = linePre[kx][1];
        if (linePre[kx + 1] && linePre[kx + 1][1] == 'o') {
          line[kx][0] = 'c'; // force 0 closed if upper right neighbour's 1 is open
        }
        completeTriangle(kx, ky, line[kx], [3, 4, 2]);
        // SE triangle
        completeTriangle(kx, ky, line[kx], [0, 1, 4]);
      } // for kx
      linePre = line;
    }); // gridMin.forEach
  } /* createGrid */
  //-----------------------------------------------------------------------------

  function analyseLoops() {
    let ng;
    let kLoop = 0; // index of current loop

    tbLoops = [];
    grid.forEach((line, ky) => {
      line.forEach((paral, ky) => {
        if (!(paral.kLoop === undefined)) return; // don't waste time for already known
        for (let side = 0; side < 4; ++side) {
          if (!(ng = findNeighbour(paral, side))) continue; // no neighbour
          if (paral.category != ng.category) {
            analyseOneLoop(paral, side);
            break; // different category : this is a side
          } // if limit between 2 catagories
        } // for side
      }); // line.forEach
    }); // grid.forEach

    grid = null; // release unused stuff

    //  -  -  -  -  -  -  -  -  -  -  -  -  -  -  -  -  -  -  -  -  -  -  -  -  -
    function analyseOneLoop(paral, side) {
      let neigh, neigh2;
      let cross;
      let loop = [];
      let paralInit = paral;
      let sideInit = side;
      let categ = paral.category;
      let segment;

      let color = `hsl(${intAlea(360)},100%,50%)`;

      while (true) {
        //      drawParallelogram(paral.kx, paral.ky, color,'#000');
        paral.kLoop = kLoop;
        segment = {
          dir: [
            [0, 2, 3, 5],
            [0, 1, 3, 4],
            [5, 1, 2, 4]
          ][categ][side],
          p0: clonePoint(paral.vertices[side]),
          p1: clonePoint(paral.vertices[(side + 1) % 4])
        };
        // extend last segment if same direction, or push onto loop if direction changes
        if (loop.length > 0 && loop[loop.length - 1].dir == segment.dir) {
          loop[loop.length - 1].p1 = segment.p1;
        } else {
          loop.push(segment);
        }

        neigh = findNeighbour(paral, (side + 1) % 4);
        if (!neigh || neigh.category != categ) {
          // continue in same parallelogram
          side = (side + 1) % 4;
        } else if (neigh && neigh.category == categ) {
          neigh2 = findNeighbour(neigh, side);
          if (neigh2 && neigh2.category == categ) {
            // turn around an angle
            paral = neigh2;
            side = (side + 3) % 4;
          } else {
            paral = neigh; // follow one side straightforward
          }
        }
        if (paral == paralInit && side == sideInit) break; // exit if back to beginning
      }
      /* combine 1st and last segment of loop if they have the same direction */
      if (loop[0].dir == loop[loop.length - 1].dir) {
        segment = loop.pop();
        loop[0].p0 = segment.p0;
      }
      loop = { polygon: loop, category: categ };
      tbLoops[kLoop++] = loop; // save new loop in table
    } // analyseOneLoop
  } // analyseLoops

  //-----------------------------------------------------------------------------

  function orthogonifyLoop(loop) {
    /* creates a modified version of the loop, using only vertical and horizontal
edges, so that shrinking is easier to evaluate.
Furthermore, the structure of each segment is modified.
The directions of the sides are modified according to their new orientation :
0 towards East, 1 towards South, 2W, 3N.
Returns the modified version of the loop
*/

    let newSegment;
    let polygon = [];
    let categ = loop.category;
    let newLoop = { category: categ, polygon: polygon };

    loop.polygon.forEach(segment => {
      newSegment = { dir: segment.dir, p0: clonePoint(segment.p0) };
      polygon.push(newSegment);
      newSegment.dir = [
        [0, 1, 1, 2, 4, 3],
        [0, 1, 2, 2, 3, 5],
        [0, 1, 2, 3, 3, 0]
      ][categ][segment.dir];
      if (categ == 0) {
        newSegment.p0[0] += newSegment.p0[1]; // x <- x + y
      } else if (categ == 2) {
        newSegment.p0[1] += newSegment.p0[0]; // y <- y + x
      }
    });

    addDxDy(polygon);

    return newLoop;
  } // orthogonifyLoop

  //-----------------------------------------------------------------------------
  function addDxDy(polygon) {
    /* for 'orthogonified' polygons only */

    let prevDir = polygon[polygon.length - 1].dir;
    polygon.forEach(segment => {
      switch (segment.dir) {
        case 0:
          segment.dy = 1;
          break;
        case 1:
          segment.dx = -1;
          break;
        case 2:
          segment.dy = -1;
          break;
        case 3:
          segment.dx = 1;
          break;
      } //
      switch (prevDir) {
        case 0:
          segment.dy = 1;
          break;
        case 1:
          segment.dx = -1;
          break;
        case 2:
          segment.dy = -1;
          break;
        case 3:
          segment.dx = 1;
          break;
      }
      prevDir = segment.dir;
    }); // polygon.forEach
  } // addDxDy

  //-----------------------------------------------------------------------------

  function shrinkPolygon(loop) {
    /* designed to work with polygons with right angles
So, polygons will have to be 'orthogonified' before being processed here

Try to shrink the polygon by multiples of 0.5, until the structure of
the polygon changes : diparition of par or whole of the polygon,
separation in several pieces

Adds to loop a 'shrink' field to indicate the amount of shrink that can be
applied before a singularity appears, and
Adds to loop a 'subLoop' field containing an array (may be empty) of (sub)loops

*/

    let polygon = [];
    let newPolyg = { category: loop.category, polygon: polygon };
    let shrinkQty = 0;
    let sidesByDir;
    let subLoops, coll, dir, segm1, segm2, segd, sege, loop1;

    addDxDy(loop.polygon);

    // take copy of loop
    // dx and dy divided by 2 because we shall apply variations by 1/2
    /* at the same time, create a list of sides by direction, useful
to check sides against opposite ones */
    loop.polygon.forEach(segment => {
      polygon.push({
        dir: segment.dir,
        p0: clonePoint(segment.p0),
        dx: segment.dx / 2,
        dy: segment.dy / 2
      });
    }); // polygon.forEach

    /* add a 'next' segment to each segment */
    polygon[polygon.length - 1].next = polygon[0]; // last one loops back to first
    for (let k = polygon.length - 2; k >= 0; --k)
      polygon[k].next = polygon[k + 1];

    evalSidesByDir(polygon);

    do {
      // shrink by 0.5
      shrinkQty += 0.5;
      polygon.forEach(segment => {
        segment.p0[0] += segment.dx; // dx previously divided by 2
        segment.p0[1] += segment.dy;
      }); // polygon.forEach
      // check for collisions between opposite sides
    } while (!checkForCollision(polygon));

    loop.shrink = shrinkQty;

    subLoops = [newPolyg];

    forSubLoops: for (let k = 0; k < subLoops.length; ++k) {
      // /!\ subLoops may be extended inside for loop

      polygon = subLoops[k].polygon;

      removeSpikes(polygon);
      if (polygon.length == 0) {
        subLoops.splice(k, 1); // remove empty loop
        --k; // to compensate for the just removed element.
        continue forSubLoops;
      }
      evalSidesByDir(polygon);
      coll = checkForCollision(polygon);
      if (coll === false) continue forSubLoops;
      ({ dir, segm1, segm2 } = coll);
      // create 1st subLoop
      loop1 = [];
      for (let segc = segm1; segc !== segm2; segc = segc.next) loop1.push(segc);
      sege = { dir: (segm2.dir + 1) % 4, p0: clonePoint(segm1.p0), next: segm1 };
      segd = { dir: segm2.dir, p0: clonePoint(segm2.p0), next: sege };
      loop1[loop1.length - 1].next = segd;
      loop1.push(segd);
      loop1.push(sege);
      subLoops.push({ category: subLoops[k].category, polygon: loop1 });
      // create 2nd subLoop
      loop1 = [];
      for (let segc = segm2; segc !== segm1; segc = segc.next) loop1.push(segc);
      sege = { dir: (segm1.dir + 1) % 4, p0: clonePoint(segm2.p0), next: segm2 };
      segd = { dir: segm1.dir, p0: clonePoint(segm1.p0), next: sege };
      loop1[loop1.length - 1].next = segd;
      loop1.push(segd);
      loop1.push(sege);
      subLoops.push({ category: subLoops[k].category, polygon: loop1 });

      subLoops.splice(k, 1); // remove loop that has just been splitted
      --k; // to compensate for the just removed element.
    } // for on subLoops

    subLoops.forEach(loop => shrinkPolygon(loop)); // recursive call

    loop.subLoops = subLoops;

    // - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -

    function evalSidesByDir(polygon) {
      sidesByDir = [[], [], [], []];
      polygon.forEach(segment => {
        sidesByDir[segment.dir].push(segment);
      }); // polygon.forEach
    } // evalSidesByDir
    // - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -

    function checkForCollision(polygon) {
      // check for collisions between opposite sides
      let s1, s2, segm1, segm2, k, idx, xa0, xa1, xb0, xb1, ya0, ya1, yb0, yb1;

      /* though equality comparison is generally not accurate between floats,
  it is actually accurate for half-integers */
      // check dir 0 against dir 2

      s1 = sidesByDir[0];
      s2 = sidesByDir[2];
      for (k = s1.length - 1; k >= 0; --k) {
        segm1 = s1[k];
        idx = s2.findIndex(elem2 => {
          if (elem2.p0[1] != segm1.p0[1]) return false;
          xa0 = segm1.p0[0];
          xa1 = segm1.next.p0[0]; // x coordinates of beginning - end
          xb0 = elem2.p0[0];
          xb1 = elem2.next.p0[0]; // x coordinates of beginning - end
          if (xa1 < xb1 || xa0 > xb0) return false;
          segm2 = elem2;
          return true;
        });
        if (idx != -1) return { dir: 0, segm1: segm1, segm2: segm2 }; // collision here
      } // for k on s1

      // check dir 1 against 3
      s1 = sidesByDir[1];
      s2 = sidesByDir[3];
      for (k = s1.length - 1; k >= 0; --k) {
        segm1 = s1[k];
        idx = s2.findIndex(elem2 => {
          if (elem2.p0[0] != segm1.p0[0]) return false;
          ya0 = segm1.p0[1];
          ya1 = segm1.next.p0[1]; // y coordinates of beginning - end
          yb0 = elem2.p0[1];
          yb1 = elem2.next.p0[1]; // y coordinates of beginning - end
          if (ya1 < yb1 || ya0 > yb0) return false;
          segm2 = elem2;
          return true;
        });
        if (idx != -1) return { dir: 1, segm1: segm1, segm2: segm2 }; // collision here
      } // for k on s1
      return false;
    } // // checkForCollision

    // - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -
    function removeSpikes(polygon) {
      let initLen = polygon.length;
      let lengthToRun = initLen;

      let stop = false;
      let touch;
      let lngSide, lngOpp;
      let beforeSide, side, nextSide, oppSide, afterSide;
      beforeSide = polygon[0];

      while (lengthToRun > 0) {
        side = beforeSide.next;
        nextSide = side.next;
        oppSide = nextSide.next;

        /* do side and oppSide touch each other ? */
        if (side.dir & 1)
          touch = side.p0[0] == oppSide.p0[0]; // vertical sides with same x
        else touch = side.p0[1] == oppSide.p0[1]; // horizontal sides with same y
        if (touch) {
          if (side.dir == oppSide.dir) {
            // oppSide in the prolongation of side
            side.next = oppSide.next;
            removeElement(polygon, nextSide);
            removeElement(polygon, oppSide);
            lengthToRun = polygon.length + 1;
          } else {
            // spike
            if (polygon.length == 4) {
              polygon.splice(0, 4); // polygon completely flat : empty it
              return; // thats'all folks
            }
            lngSide = mmax(
              mabs(nextSide.p0[0] - side.p0[0]),
              mabs(nextSide.p0[1] - side.p0[1])
            );
            afterSide = oppSide.next;
            lngOpp = mmax(
              mabs(afterSide.p0[0] - oppSide.p0[0]),
              mabs(afterSide.p0[1] - oppSide.p0[1])
            );

            if (lngSide >= lngOpp) {
              side.next = afterSide;
              afterSide.dx = nextSide.dx;
              afterSide.dy = nextSide.dy;
              removeElement(polygon, oppSide);
            } else {
              oppSide.p0 = side.p0;
              beforeSide.next = oppSide;
              removeElement(polygon, side);
            }
            removeElement(polygon, nextSide);
            lengthToRun = polygon.length + 1;
          }
        }
        beforeSide = beforeSide.next;
        --lengthToRun;
      } // while lengthToRun
    } // removeSpikes

    // - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -

    function removeSpike(firstSide, polygon) {
      let lPoly = polygon.length;
      let idxSide = polygon.indexOf(firstSide);
      let idxPrev = idxSide - 1;
      if (idxPrev < 0) idxPrev = lPoly - 1;
      let prevSide = polygon[idxPrev];
      let nextSide = firstSide.next;
      let oppSide = nextSide.next;
      let afterSide = oppSide.next;
      let lngSide = mmax(
        mabs(nextSide.p0[0] - firstSide.p0[0]),
        mabs(nextSide.p0[1] - firstSide.p0[1])
      );
      let lngOpp = mmax(
        mabs(afterSide.p0[0] - oppSide.p0[0]),
        mabs(afterSide.p0[1] - oppSide.p0[1])
      );

      if (lngOpp <= lngSide) {
        firstSide.next = afterSide; // connect first to after
        removeElement(sidesByDir[oppSide.dir], oppSide); // remove opp side
        removeElement(polygon, oppSide);
        afterSide.dx = nextSide.dx;
        afterSide.dy = nextSide.dy;
      } else {
        oppSide.p0 = firstSide.p0; // change origin of opp
        prevSide.next = oppSide; // connect prev to opp
        removeElement(sidesByDir[firstSide.dir], firstSide); // remove first side
        removeElement(polygon, firstSide);
      }
      // remove next side in all cases (length  = 0)
      removeElement(sidesByDir[nextSide.dir], nextSide);
      removeElement(polygon, nextSide);
      if (lngOpp == lngSide) {
        // two sides of spike of equal lengths
        if (prevSide.dir != afterSide.dir) {
          //
          /* prev and after go in opposite directions : this is a new spike */
          removeSpike(prevSide, polygon);
        } else {
          /* prev and after go the same direction :
          remove 0-length segment, and connect prev and after */
          removeElement(sidesByDir[firstSide.dir], firstSide); // remove first side
          removeElement(polygon, firstSide);
          removeElement(sidesByDir[afterSide.dir], afterSide); // remove first side
          removeElement(polygon, afterSide);
          prevSide.next = afterSide.next;
        }
      } // if (lngOpp == lngSide)
    } // removeSpike
  } // shrinkPolygon

  //-----------------------------------------------------------------------------
  function calculateShrinkMax(loop) {
    /* shrinkMax = shrink + max of the shrinkMax of subLoops */

    loop.shrinkMax = loop.shrink;
    if (loop.subLoops.length == 0) return;
    loop.shrinkMax += loop.subLoops.reduce((mx, lp) => {
      calculateShrinkMax(lp);
      return lp.shrinkMax > mx ? lp.shrinkMax : mx;
    }, 0);
  } // calculateShrinkMax

  //-----------------------------------------------------------------------------
  /* takes an 'orthogonified' loop
  with a shrink amount
applies shrink, skews, scales and draws
*/

  function drawPolygon(loop, shrink, fillColor, strokeColor, width = 1) {
    let x, y;

    let polygon = loop.polygon;
    let categ = loop.category;

    ctx.beginPath();

    polygon.forEach((segment, k) => {
      [x, y] = segment.p0;
      x += segment.dx * shrink;
      y += segment.dy * shrink;
      switch (categ) {
        case 0:
          x -= y;
          break;
        case 2:
          y -= x;
      }
      [x, y] = screenCoordinates([x, y]);
      if (k == 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }); // forEach
    ctx.closePath();
    if (fillColor) {
      ctx.fillStyle = fillColor;
      ctx.fill();
    }
    if (strokeColor) {
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = width;
      ctx.stroke();
    }
  } // drawPolygon

  //-----------------------------------------------------------------------------
  function displayAnim(lp, baseShrink, currentShrink, color) {
    let rShrink = currentShrink - baseShrink;

    if (rShrink > lp.shrink) {
      // animate subLoops - if any
      lp.subLoops.forEach(sLoop => {
        displayAnim(sLoop, baseShrink + lp.shrink, currentShrink, color);
      });
    } else {
      drawPolygon(lp, rShrink, `rgba(0,0,0,0.05)`, color, 2);
    }
  } // displayAnim

  //-----------------------------------------------------------------------------
  function evaluateBounds() {
    /* calculates extreme values of indices that will have to be used to
cover the full screen with parallelograms of sides side0 and side1
the screen coordinates are in the range 0..maxx, 0..maxy
*/

    let xecr, yecr;

    let ls0 = mhypot(xSide0, ySide0);
    let ls1 = mhypot(xSide1, ySide1);
    if (ls0 < 1) throw 'side0 too small';
    if (ls1 < 1) throw 'side1 too small';

    let nb0, nb1;

    let det = xSide0 * ySide1 - xSide1 * ySide0; // determinant
    // check angle - about 10 degrees limit
    if (mabs(det) / ls0 / ls1 < 0.17) throw 'angle side0 - side1 too small';

    // calculate coordinates of 4 corners of screen in the side0 - side1 system

    let k0A = 0;
    let k1A = 0;

    let k0B = (maxx * ySide1) / det;
    let k1B = (-maxx * ySide0) / det;

    let k0C = (maxx * ySide1 - maxy * xSide1) / det;
    let k1C = (xSide0 * maxy - ySide0 * maxx) / det;

    let k0D = (-maxy * xSide1) / det;
    let k1D = (xSide0 * maxy) / det;

    /* add 1 row at every end to be sure to really cover the whole screen */

    let k0min = mfloor(mmin(k0A, k0B, k0C, k0D)) - 1;
    let k0max = mceil(mmax(k0A, k0B, k0C, k0D)) + 1;
    let k1min = mfloor(mmin(k1A, k1B, k1C, k1D)) - 1;
    let k1max = mceil(mmax(k1A, k1B, k1C, k1D)) + 1;

    offs0 = k0min;
    offs1 = k1min;
    nb0 = k0max - offs0;
    nb1 = k1max - offs1;

    gridMin = [];
    gridMax = [];

    let deltax = 2 * (mabs(xSide0) + mabs(xSide1));
    let deltay = 2 * (mabs(ySide0) + mabs(ySide1));

    for (let k1 = 0; k1 < nb1; ++k1) {
      let line = [];
      for (let k0 = 0; k0 < nb0; ++k0) {
        xecr = (k0 + offs0) * xSide0 + (k1 + offs1) * xSide1;
        yecr = (k0 + offs0) * ySide0 + (k1 + offs1) * ySide1;
        if (xecr < -deltax || xecr > maxx + deltax) continue;
        if (yecr < -deltay || yecr > maxy + deltay) continue;

        if (gridMin[k1] === undefined) gridMin[k1] = k0;
        gridMax[k1] = k0;

        line[k0] = { k0: k0, k1: k1 };
      } // for k0
    } // for k1
  } //

  //-----------------------------------------------------------------------------
  // returns false if nothing can be done, true if drawing done

  function startOver() {
    // canvas dimensions

    maxx = window.innerWidth;
    maxy = window.innerHeight;

    canv.style.left = (window.innerWidth - maxx) / 2 + 'px';
    canv.style.top = (window.innerHeight - maxy) / 2 + 'px';

    ctx.canvas.width = maxx;
    ctx.canvas.height = maxy;
    ctx.lineJoin = 'round'; // placed here because reset when canvas resized

    angle0 = alea(m2PI);
    do {
      angle1 = alea(m2PI);
    } while (mabs(msin(angle1 - angle0)) < 0.7);

    lSide0 = alea(40, 80);
    lSide1 = alea(30, 80);

    // limitations on angles and lengths for better results
    angle1 = angle0 + (alea(0.9, 2.1) * mPI) / 3;
    lSide1 = lSide0 * alea(0.8, 1.25);

    xSide0 = lSide0 * Math.cos(angle0);
    ySide0 = lSide0 * Math.sin(angle0);
    xSide1 = lSide1 * Math.cos(angle1);
    ySide1 = lSide1 * Math.sin(angle1);

    evaluateBounds();
    createGrid();

    analyseLoops();

    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, maxx, maxy);

    // analyze shrinking of all polygons
    tbPolys = [];
    tbLoops.forEach((loop, k) => {
      let lp = orthogonifyLoop(loop);
      shrinkPolygon(lp);
      tbPolys.push(lp);
      calculateShrinkMax(lp);
    });
    tbLoops = null; // remove useless stuff

    lDiag = mhypot(xSide0 - xSide1, ySide0 - ySide1);
    dShrink = 1 / mmax(lSide0, lSide1, lDiag); // to be sure not to exceed 0.5 px change at every step

    anims = tbPolys.slice(); // all animations stopped
    idxAnim = -1;
    topPause = -1; // not in pause, run animation

    return true; // ok
  } // startOver

  // - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -
  let clickCanvas = (function () {
    let kpolyg = 0;
    return function () {
      if (event.target.tagName == 'CANVAS') click = true;
    };
  })();

  // - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -

  function animate(tStamp) {
    let poly; //

    if (idAnim) window.cancelAnimationFrame(idAnim);
    idAnim = undefined;

    if (click && startOver()) click = false;

    if (topPause == -1 && anims.length > 0) {
      if (idxAnim == -1) {
        // prepare animation
        arrayShuffle(anims); // random order for animation

        monochrome = alea(5) > 1;
        if (monochrome) {
          if (typeof globHue != 'number') globHue = intAlea(360);
          else globHue = (globHue + 180 + intAlea(-100, +100)) % 360;
        }
        idxAnim = 0; // point to beginning of anims
        animsOn = [];
      }
      if (animsOn.length < nbpF && idxAnim < anims.length) {
        // animate next polygon
        let nAnim = anims[idxAnim++];
        nAnim.cntFading = 0;
        animsOn.push(nAnim);
        if (monochrome) {
          nAnim.color = `hsl(${globHue},${intAlea(50, 100)}%,${intAlea(
            20,
            80
          )}%)`;
        } else {
          nAnim.color = `hsl(${intAlea(360)},100%,50%)`;
        }
        nAnim.timer = nAnim.shrinkMax;
      } // if new animation

      animsOn.forEach(lp => {
        if (lp.timer > 0.05) {
          displayAnim(lp, 0, lp.timer, lp.color);
          lp.timer -= dShrink;
        } else {
          if (lp.cntFading > 0) {
            displayAnim(lp, 0, 0.05, lp.color);
            lp.cntFading--;
          } else {
            drawPolygon(lp, 0.05, undefined, lp.color, 2);
            removeElement(animsOn, lp); // send it back to animsOff
            if (animsOn.length == 0) {
              topPause = tStamp; // lauch timer for pause
              idxAnim = -1;
            } // if end of all animations
          }
        } // if end of one piece of animation
      }); // animsOn.forEach
    } else {
      if (tStamp - topPause > pauseDuration) {
        // waiting for more than 10 seconds ?
        topPause = -1; // end of pause
      }
    } // if animsOn
    idAnim = window.requestAnimationFrame(animate);

    if (tStamp) prevTStamp = tStamp;
  } // animate
  //------------------------------------------------------------------------
  //------------------------------------------------------------------------
  // beginning of execution

  {
    canv = document.createElement('canvas');
    canv.style.position = 'absolute';
    document.body.appendChild(canv);
    ctx = canv.getContext('2d');
  } // canvas creation

  window.addEventListener('click', clickCanvas);
  //  window.addEventListener('resize',resize);

  animate();
  click = true; // to run startOver
}); // window load listener
