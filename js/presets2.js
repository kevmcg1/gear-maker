"use strict";
/* Gear Maker — fifty more mechanisms. A part is [type, settings, parent index, 'm' mesh | 's' same shaft, angle].
   The first part is the driver; every later one is meshed with the same auto-fit used by hand. */
(function(){
const G = () => GW.Gears;
const S = (group, id, name, note, why, parts) => ({ id, group, name, note, why,
  build(x, y){
    const made = [];
    parts.forEach((p, i) => {
      const [type, o, parent, kind, a] = p;
      const g = G().add(type, Object.assign({}, o, i ? {} : { px: x, py: y }));
      made.push(g);
      if(parent == null) return;
      const shaft = kind === 's';
      GW.meshAuto(g, made[parent], shaft ? 'same shaft' : 'mesh');
      if(a != null) G().set(g, shaft ? 'shaftPhase' : 'meshAngle', a);
      if(o.shaftOffset != null) G().set(g, 'shaftOffset', o.shaftOffset);
      if(o.meshOffset != null) G().set(g, 'meshOffset', o.meshOffset);
      if(o.shaftAngle != null) G().set(g, 'shaftAngle', o.shaftAngle);
    });
    return made;
  } });

const sp = (name, z, extra) => Object.assign({ name, z }, extra);
const pin = (name, z, extra) => Object.assign({ name, z, x: 0.4 }, extra);   // small pinions are shifted so the roots are not undercut

const A = 'Gear trains', B = 'Gearboxes', C = 'Ring & planetary', D = 'Linear motion', E = 'Helical & herringbone',
      F = 'Right angle', H = 'Worm drives', I = 'Chain & belt', J = 'Clocks & special';

const list = [
  /* ---------------- gear trains ---------------- */
  S(A, 'overdrive', 'Overdrive (speed-up pair)', 'A big gear drives a small one: 3× faster.', 'The big wheel turns once while the small one turns three times. Speed goes up and twisting force goes down.',
    [['spur', sp('Big driver', 54, { bodyStyle: 'spoked', spokes: 6, bore: 10 })], ['spur', sp('Fast pinion', 18), 0, 'm', 0]]),
  S(A, 'twoidler', 'Double idler (direction flip)', 'Two idlers make the output turn the opposite way.', 'Each mesh flips direction. With two gears in between there are three flips, so the output turns against the input.',
    [['spur', sp('Input', 18)], ['spur', sp('Idler 1', 18), 0, 'm', 25], ['spur', sp('Idler 2', 18), 1, 'm', -25], ['spur', sp('Output', 18), 2, 'm', 25]]),
  S(A, 'split', 'Power split (two outputs)', 'One pinion drives two wheels on opposite sides.', 'The center gear shares its power between two outputs that turn the same way as each other.',
    [['spur', pin('Center pinion', 14)], ['spur', sp('Left output', 30), 0, 'm', 180], ['spur', sp('Right output', 42), 0, 'm', 0]]),
  S(A, 'quad', 'Four-spindle drive head', 'One center gear turns four spindles together.', 'Drill heads use this to cut four holes at once: every spindle is geared to the same center wheel.',
    [['spur', sp('Center', 32, { bore: 10 })], ['spur', sp('Spindle 1', 18), 0, 'm', 45], ['spur', sp('Spindle 2', 18), 0, 'm', 135], ['spur', sp('Spindle 3', 18), 0, 'm', -135], ['spur', sp('Spindle 4', 18), 0, 'm', -45]]),
  S(A, 'pump', 'Gear pump rotors', 'Two equal wide rotors carry fluid round the outside.', 'Oil is trapped in the tooth spaces, carried round the casing and squeezed out where the teeth meet.',
    [['spur', pin('Drive rotor', 11, { m: 4, thick: 22, finish: 'steel' })], ['spur', pin('Idle rotor', 11, { m: 4, thick: 22, finish: 'steel' }), 0, 'm', 0]]),
  S(A, 'instrument', 'Fine-pitch instrument train', 'Tiny module 0.5 teeth for gauges and dials.', 'Small teeth give smooth, precise motion with little load, as inside a dial gauge.',
    [['spur', sp('Sensor pinion', 20, { m: 0.5, thick: 2.5, bore: 2 })], ['spur', sp('Multiplier', 80, { m: 0.5, thick: 2, bore: 3, bodyStyle: 'spoked', spokes: 4, spokeW: 2 }), 0, 'm', 0], ['spur', sp('Pointer pinion', 18, { m: 0.5, thick: 2.5, bore: 1.5 }), 1, 'm', -50]]),
  S(A, 'lightweight', 'Lightweight racing gears', 'Thin webs and lightening holes cut the mass.', 'Racing gears remove material that carries little load so the shafts can spin up faster.',
    [['spur', sp('Primary', 36, { thick: 10, bodyStyle: 'webbed', webT: 2, holeN: 6, holeD: 10, bore: 10 })], ['spur', sp('Secondary', 48, { thick: 10, bodyStyle: 'spoked', spokes: 8, spokeW: 3, bore: 10 }), 0, 'm', 0]]),
  S(A, 'motor', 'Keyed motor reducer', 'Keyway on the pinion, hub on the wheel.', 'A key stops the pinion slipping on the motor shaft; the long hub keeps the wheel square.',
    [['spur', pin('Motor pinion', 14, { bore: 8, keyW: 2, keyD: 1, hubDia: 18, hubUp: 8 })], ['spur', sp('Keyed wheel', 56, { bore: 14, keyW: 5, keyD: 2.3, hubDia: 28, hubUp: 8, bodyStyle: 'webbed' }), 0, 'm', 0]]),
  S(A, 'dflat', 'D-shaft hobby drive', 'Flat-sided bores for small DC motors.', 'The flat on the bore matches the flat on the motor shaft, so no key or screw is needed.',
    [['spur', pin('Servo pinion', 12, { m: 1, bore: 4, dFlat: 0.6 })], ['spur', sp('Arm gear', 48, { m: 1, bore: 6, dFlat: 0.9, holeN: 4, holeD: 8 }), 0, 'm', 0]]),

  /* ---------------- gearboxes ---------------- */
  S(B, 'reverted', 'Reverted train (in line)', 'Input and output share one axis.', 'Both stages have the same center distance, so the output shaft lines up with the input, as in a lathe back gear.',
    [['spur', sp('Input', 18)], ['spur', sp('Lay gear', 36), 0, 'm', 0], ['spur', sp('Lay pinion', 18), 1, 's'], ['spur', sp('Output', 36), 2, 'm', 180]]),
  S(B, 'triple', 'Triple reduction (27:1)', 'Three 3:1 stages stacked on two shafts and an output.', 'Each stage divides the speed by three, so three stages divide it by twenty-seven.',
    [['spur', pin('Input', 12)], ['spur', sp('Wheel 1', 36), 0, 'm', 0], ['spur', pin('Pinion 2', 12), 1, 's'], ['spur', sp('Wheel 2', 36), 2, 'm', 70], ['spur', pin('Pinion 3', 12), 3, 's'], ['spur', sp('Output', 36), 4, 'm', 0]]),
  S(B, 'constmesh', 'Constant-mesh gearbox', 'A layshaft with three ratios always in mesh.', 'All pairs stay meshed. In a real gearbox a sliding collar picks which output gear drives the shaft.',
    [['spur', sp('Layshaft low', 18, { thick: 8 })], ['spur', sp('Layshaft mid', 26, { thick: 8, shaftOffset: 14 }), 0, 's'], ['spur', sp('Layshaft high', 34, { thick: 8, shaftOffset: 14 }), 1, 's'], ['spur', sp('First gear', 38), 0, 'm', 0], ['spur', sp('Second gear', 30), 1, 'm', 0], ['spur', sp('Third gear', 22), 2, 'm', 0]]),
  S(B, 'wincher', 'Winch back-gear', 'Hand pinion, big wheel, and a second slow stage.', 'Two stages let one person lift a heavy load slowly with a small handle.',
    [['spur', pin('Handle pinion', 12, { m: 3 })], ['spur', sp('Back gear', 48, { m: 3, bodyStyle: 'spoked', spokes: 6 }), 0, 'm', 0], ['spur', pin('Drum pinion', 14, { m: 3, thick: 14 }), 1, 's'], ['spur', sp('Drum wheel', 42, { m: 3, thick: 14, bodyStyle: 'webbed', holeN: 6, holeD: 16 }), 2, 'm', -60]]),

  /* ---------------- ring and planetary ---------------- */
  S(C, 'inpair', 'Internal reduction', 'A pinion inside a ring: both turn the same way.', 'The teeth are on the inside of the ring, so the pair is compact and the direction does not flip.',
    [['spur', sp('Pinion', 18)], ['internal', { name: 'Ring gear', z: 60 }, 0, 'm', 0]]),
  S(C, 'ringdrive', 'Ring-driven speed-up', 'The ring is the driver and spins the pinion.', 'Driving the large ring makes the small pinion turn much faster, as in some hand tools.',
    [['internal', { name: 'Driving ring', z: 56 }], ['spur', sp('Output pinion', 18), 0, 'm', 90]]),
  S(C, 'planet4', 'Four-planet epicyclic', 'Four planets share the load.', 'More planets split the force more ways, so each tooth carries less.',
    [['spur', sp('Sun', 24)], ['spur', sp('Planet N', 18), 0, 'm', 90], ['spur', sp('Planet W', 18), 0, 'm', 180], ['spur', sp('Planet S', 18), 0, 'm', -90], ['spur', sp('Planet E', 18), 0, 'm', 0], ['internal', { name: 'Ring', z: 60 }, 4, 'm', 0]]),
  S(C, 'planet2', 'Two-planet reducer', 'A small epicyclic with two opposite planets.', 'Opposite planets balance the side forces on the sun shaft.',
    [['spur', sp('Sun', 20)], ['spur', sp('Planet A', 20), 0, 'm', 0], ['spur', sp('Planet B', 20), 0, 'm', 180], ['internal', { name: 'Ring', z: 60 }, 1, 'm', 0]]),
  S(C, 'slew', 'Slew drive with twin pinions', 'Two motors turn one large internal ring.', 'Cranes and turrets use two pinions on one ring to share the torque.',
    [['internal', { name: 'Slew ring', z: 80, rimW: 7 }], ['spur', sp('Motor pinion 1', 18), 0, 'm', 30], ['spur', sp('Motor pinion 2', 18), 0, 'm', -150]]),
  S(C, 'ringidler', 'Idler inside a ring', 'Pinion, idler and ring in a row.', 'The idler reverses the pinion so the ring turns opposite to the input.',
    [['spur', sp('Input', 18)], ['spur', sp('Idler', 24), 0, 'm', 0], ['internal', { name: 'Ring', z: 80 }, 1, 'm', 0]]),

  /* ---------------- linear motion ---------------- */
  S(D, 'gripper', 'Two-jaw parallel gripper', 'One pinion moves two racks in opposite directions.', 'The racks sit on opposite sides of the pinion, so they close and open together.',
    [['spur', sp('Jaw pinion', 18)], ['rack', { name: 'Upper jaw', z: 10 }, 0, 'm', 90], ['rack', { name: 'Lower jaw', z: 10 }, 0, 'm', -90]]),
  S(D, 'rackidler', 'Rack driven through an idler', 'An idler keeps the motor clear of the rack.', 'The idler changes the rack direction and moves the drive shaft away from the slide.',
    [['spur', sp('Motor gear', 20)], ['spur', sp('Idler', 22), 0, 'm', -90], ['rack', { name: 'Slide rack', z: 16 }, 1, 'm', -90]]),
  S(D, 'actuator', 'Geared linear actuator', 'A reduction stage before the rack.', 'Slowing the motor first gives a slow, strong push.',
    [['spur', pin('Motor pinion', 12)], ['spur', sp('Reduction wheel', 48), 0, 'm', 0], ['spur', sp('Rack pinion', 18, { shaftOffset: 14, thick: 12 }), 1, 's'], ['rack', { name: 'Ram', z: 16, thick: 12 }, 2, 'm', -90]]),
  S(D, 'rackdrive', 'Rack-driven pinion', 'Straight motion turns a wheel.', 'Pushing the rack spins the gear, the way a push-down spinning top works.',
    [['rack', { name: 'Push rack', z: 16 }], ['spur', sp('Spun gear', 20), 0, 'm', 90]]),
  S(D, 'indicator', 'Plunger dial indicator', 'A tiny push on the rack spins the pointer many times less far.', 'The plunger rack turns a pinion, and a larger wheel on the same shaft multiplies that into pointer movement.',
    [['rack', { name: 'Plunger', m: 1, z: 20, thick: 6 }], ['spur', sp('Rack pinion', 18, { m: 1, thick: 6, bore: 4 }), 0, 'm', 90], ['spur', sp('Multiplier wheel', 60, { m: 1, thick: 4, bore: 4, shaftOffset: 9 }), 1, 's'], ['spur', sp('Pointer pinion', 18, { m: 1, thick: 4, bore: 4 }), 2, 'm', 40]]),

  /* ---------------- helical and herringbone ---------------- */
  S(E, 'heltrain', 'Helical idler train', 'Three quiet gears with alternating hands.', 'Each neighboring pair has opposite helix hands, which is what lets them mesh.',
    [['helical', sp('Input', 20, { helix: 20, thick: 14 })], ['helical', sp('Idler', 28, { thick: 14 }), 0, 'm', 20], ['helical', sp('Output', 20, { thick: 14 }), 1, 'm', -30]]),
  S(E, 'heltwo', 'Two-stage helical reducer', 'The quiet reducer found on electric motors.', 'Helical teeth come into contact gradually, so a fast first stage stays quiet.',
    [['helical', sp('Motor pinion', 16, { helix: 25, thick: 14, x: 0.2 })], ['helical', sp('Wheel 1', 48, { thick: 12 }), 0, 'm', 0], ['helical', sp('Pinion 2', 18, { helix: -15, thick: 16, shaftOffset: 18 }), 1, 's'], ['helical', sp('Output wheel', 40, { thick: 16 }), 2, 'm', 40]]),
  S(E, 'herrtwo', 'Herringbone turbine reducer', 'Two stages with no end thrust.', 'The two helix halves push against each other, so the bearings take no sideways load.',
    [['herring', sp('Turbine pinion', 18, { helix: 30, thick: 20, vgap: 2 })], ['herring', sp('Wheel', 45, { thick: 20, vgap: 2 }), 0, 'm', 0], ['spur', sp('Output pinion', 18, { shaftOffset: 22 }), 1, 's'], ['spur', sp('Output gear', 36), 2, 'm', -50]]),
  S(E, 'herrsplit', 'Herringbone split drive', 'One herringbone pinion drives two wheels.', 'Large marine drives share torque between two wheels with no end thrust.',
    [['herring', sp('Pinion', 20, { helix: 25, thick: 18, vgap: 2 })], ['herring', sp('Port wheel', 36, { thick: 18, vgap: 2 }), 0, 'm', 180], ['herring', sp('Starboard wheel', 36, { thick: 18, vgap: 2 }), 0, 'm', 0]]),
  S(E, 'steep', 'High-helix screw-like pair', 'A 40° helix for very smooth running.', 'A steep helix means several teeth always share the load, at the price of more end thrust.',
    [['helical', sp('Steep pinion', 18, { helix: 40, thick: 22 })], ['helical', sp('Steep wheel', 30, { thick: 22 }), 0, 'm', 0]]),
  S(E, 'helrack', 'Helical rack and pinion', 'Slanted rack teeth for CNC axes.', 'A helical rack runs smoother and carries more than a straight one.',
    [['helical', sp('Pinion', 20, { helix: 20, thick: 14 })], ['rack', { name: 'Helical rack', z: 16, thick: 14 }, 0, 'm', -90]]),

  /* ---------------- right angle ---------------- */
  S(F, 'rightbox', 'Right-angle gearbox', 'A spur stage, then a corner.', 'The spur pair slows the shaft and the bevel pair turns the drive ninety degrees.',
    [['spur', pin('Input', 14)], ['spur', sp('Wheel', 32), 0, 'm', 0], ['bevel', sp('Bevel pinion', 18, { thick: 8, shaftOffset: 16 }), 1, 's'], ['bevel', sp('Bevel wheel', 30, { thick: 8 }), 2, 'm', 0]]),
  S(F, 'handdrill', 'Hand drill', 'A big bevel wheel spins a small chuck pinion.', 'Turning the crank once spins the chuck several times, around a right angle.',
    [['bevel', sp('Crank wheel', 45, { thick: 9 })], ['bevel', sp('Chuck pinion', 15, { thick: 9, x: 0 }), 0, 'm', 0]]),
  S(F, 'bevel60', 'Shafts at 60 degrees', 'Bevels do not have to be square.', 'The cone angles are chosen so the two shafts meet at sixty degrees.',
    [['bevel', sp('Driver', 20, { thick: 8 })], ['bevel', sp('Driven', 28, { thick: 8, shaftAngle: 60 }), 0, 'm', 0]]),
  S(F, 'bevel120', 'Shafts at 120 degrees', 'An obtuse-angle bevel pair.', 'Wider cones let the drive leave at one hundred and twenty degrees.',
    [['bevel', sp('Driver', 20, { thick: 8 })], ['bevel', sp('Driven', 24, { thick: 8, shaftAngle: 120 }), 0, 'm', 0]]),
  S(F, 'axle', 'Rear axle final drive', 'Spiral bevel pinion and ring wheel with a stub axle gear.', 'The spiral teeth turn the propshaft drive across to the wheels quietly.',
    [['spiralbevel', sp('Pinion', 20, { thick: 9, x: 0 })], ['spiralbevel', sp('Crown wheel', 40, { thick: 9 }), 0, 'm', 0], ['spur', sp('Axle gear', 24, { shaftOffset: 18 }), 1, 's']]),
  S(F, 'windmill', 'Windmill head', 'A face gear turns the vertical shaft, then spur gears.', 'Old mills used face wheels to turn the sail shaft down to the millstones.',
    [['crown', sp('Face wheel', 44, { thick: 6, faceW: 10, bore: 10 })], ['spur', sp('Lantern pinion', 18, { thick: 10 }), 0, 'm', 0], ['spur', sp('Spindle gear', 18, { shaftOffset: 16 }), 1, 's'], ['spur', sp('Millstone gear', 30), 2, 'm', 0]]),
  S(F, 'facetwin', 'Face gear with two pinions', 'One crown drives two shafts that turn opposite ways.', 'Pinions on opposite sides of a face gear counter-rotate, useful for twin propellers.',
    [['crown', sp('Face gear', 48, { thick: 6, faceW: 10, bore: 10 })], ['spur', sp('Pinion left', 18, { thick: 10 }), 0, 'm', 180], ['spur', sp('Pinion right', 18, { thick: 10 }), 0, 'm', 0]]),

  /* ---------------- worm drives ---------------- */
  S(H, 'worm1', 'Single-start holding worm', 'A very large ratio that cannot be back-driven.', 'One turn of the worm moves the wheel one tooth, and friction stops the load turning the worm back.',
    [['worm', { name: 'Worm', m: 2, starts: 1, wormDia: 24, thick: 40 }], ['wormwheel', sp('Wheel', 40, { thick: 12, throatR: 10, bore: 10 }), 0, 'm']]),
  S(H, 'worm4', 'Four-start fast worm', 'A steep lead for a small ratio.', 'Four threads advance four teeth per turn and can be driven backwards.',
    [['worm', { name: 'Four-start worm', m: 2, starts: 4, wormDia: 22, thick: 40 }], ['wormwheel', sp('Wheel', 32, { thick: 12, throatR: 9, bore: 10 }), 0, 'm']]),
  S(H, 'wormleft', 'Left-hand worm drive', 'A mirror-image thread reverses the output.', 'Changing the hand of the thread changes which way the wheel turns.',
    [['worm', { name: 'Left-hand worm', m: 2, starts: 2, hand: 'left', wormDia: 20, thick: 44 }], ['wormwheel', sp('Wheel', 36, { thick: 12, throatR: 8, bore: 10 }), 0, 'm']]),
  S(H, 'wormspur', 'Worm gear motor', 'Worm stage followed by a spur stage.', 'The worm gives a big first reduction; the spur pair sets the final speed.',
    [['worm', { name: 'Motor worm', m: 2, starts: 1, wormDia: 20, thick: 36 }], ['wormwheel', sp('Wheel', 30, { thick: 10, throatR: 8, bore: 8 }), 0, 'm'], ['spur', pin('Output pinion', 14, { shaftOffset: 24, bore: 8 }), 1, 's'], ['spur', sp('Output gear', 28), 2, 'm', 0]]),
  S(H, 'jack', 'Worm screw jack', 'Worm, wheel, pinion and a lifting rack.', 'The worm holds the load wherever it stops, so the rack cannot slide back.',
    [['worm', { name: 'Handle worm', m: 2, starts: 1, wormDia: 20, thick: 36 }], ['wormwheel', sp('Wheel', 30, { thick: 10, throatR: 8, bore: 8 }), 0, 'm'], ['spur', sp('Lift pinion', 18, { shaftOffset: 24, bore: 8 }), 1, 's'], ['rack', { name: 'Lift column', z: 14 }, 2, 'm', 0]]),

  /* ---------------- chain and belt ---------------- */
  S(I, 'bicycle', 'Bicycle drivetrain', 'A large chainring spins a small rear cog.', 'Each turn of the pedals turns the back wheel several times.',
    [['sprocket', sp('Chainring', 44)], ['sprocket', sp('Rear cog', 16, { meshOffset: 90 }), 0, 'm', 0]]),
  S(I, 'chaintwo', 'Two-stage chain reduction', 'Two chains in separate planes.', 'A jackshaft carries a small sprocket for the second chain, multiplying the reduction.',
    [['sprocket', sp('Motor sprocket', 14)], ['sprocket', sp('Jackshaft wheel', 36, { meshOffset: 50 }), 0, 'm', 0], ['sprocket', sp('Jackshaft sprocket', 14, { shaftOffset: 22 }), 1, 's'], ['sprocket', sp('Final wheel', 32, { meshOffset: 50 }), 2, 'm', 60]]),
  S(I, 'gearchain', 'Gear and chain drive', 'A spur reduction feeding a chain.', 'The gears do the slowing near the motor and the chain carries power to a distant shaft.',
    [['spur', pin('Motor pinion', 14)], ['spur', sp('Gear', 42), 0, 'm', 180], ['sprocket', sp('Sprocket', 16, { shaftOffset: 16, bore: 6 }), 1, 's'], ['sprocket', sp('Remote sprocket', 24, { meshOffset: 80 }), 2, 'm', 0]]),
  S(I, 'beltcnc', 'Belt-driven rack axis', 'A timing belt feeds a pinion and rack.', 'The belt isolates the motor from shocks before the rack and pinion move the axis.',
    [['pulley', sp('Motor pulley', 20, { bore: 4 })], ['pulley', sp('Axis pulley', 60, { meshOffset: 40 }), 0, 'm', 0], ['spur', sp('Axis pinion', 18, { shaftOffset: 22, bore: 5 }), 1, 's'], ['rack', { name: 'Axis rack', z: 18 }, 2, 'm', -90]]),
  S(I, 'belttwo', 'Two-stage belt reduction', 'Printer-style double belt stage.', 'Two small belt stages give a large ratio with no backlash from gears.',
    [['pulley', sp('Stepper pulley', 20, { bore: 4 })], ['pulley', sp('Mid pulley', 48, { meshOffset: 30, bore: 4 }), 0, 'm', 0], ['pulley', sp('Mid drive pulley', 20, { shaftOffset: 20, bore: 4 }), 1, 's'], ['pulley', sp('Output pulley', 54, { meshOffset: 30 }), 2, 'm', 70]]),

  /* ---------------- clocks and special ---------------- */
  S(J, 'motionwork', 'Clock motion work (12:1)', 'Makes the hour hand turn once per twelve minute-hand turns.', 'Two cycloidal stages of 3:1 and 4:1 multiply to twelve to one.',
    [['cycloid', sp('Cannon pinion', 12)], ['cycloid', sp('Minute wheel', 36), 0, 'm', 0], ['cycloid', sp('Minute pinion', 10, { shaftOffset: 6 }), 1, 's'], ['cycloid', sp('Hour wheel', 40), 2, 'm', 180]]),
  S(J, 'cycdrive', 'Cycloidal drive (11:1)', 'Pin ring held, lobed disc wobbling on an eccentric, slow output on six pins.', 'The red input shaft carries an off-center cam. It rolls the disc round inside the ring of pins. The disc has one lobe fewer than there are pins, so each input turn moves it back by one lobe: eleven turns in, one turn out. The six gray pins pick up that slow turn.',
    [['pinring', { name: 'Pin ring (held)', z: 12, m: 6, rpm: 40 }], ['cyclodisc', { name: 'Cycloid disc', z: 11, m: 6 }, 0, 'm', 0]]),
  S(J, 'pulsefeed', 'Pulsing feeder', 'Elliptical gears give a slow-fast feed stroke.', 'The output speeds up and slows down once per turn, then a spur pair carries it on.',
    [['elliptical', { name: 'Ellipse driver', z: 36, majorA: 30, ecc: 0.3 }], ['elliptical', { name: 'Ellipse follower', z: 36, majorA: 30, ecc: 0.3 }, 0, 'm', 0], ['spur', sp('Feed gear', 24, { shaftOffset: 14, bore: 5 }), 1, 's'], ['spur', sp('Roller gear', 36), 2, 'm', 0]]),
  S(J, 'splinebox', 'Splined gear cartridge', 'A spline hub and a gear share one shaft.', 'Splines let a part slide along the shaft while still being driven, as in a shifting gearbox.',
    [['spline', { name: 'Spline shaft', z: 20, thick: 60 }], ['splinehub', { name: 'Sliding hub', z: 20, thick: 12, rimW: 5, opacity: 0.85 }, 0, 'm'], ['spur', sp('Shaft gear', 30, { shaftOffset: 44, bore: 12 }), 0, 's'], ['spur', sp('Mating gear', 20), 2, 'm', 0]])
];

/* same coloring and backlash rules as the first samples */
list.forEach(p => {
  const build = p.build;
  p.build = function(x, y){
    const before = new Set(G().list), made = build.call(this, x, y);
    G().list.filter(g => !before.has(g)).forEach((g, i) => { G().set(g, 'color', GW.sampleColor(i)); const mb = GW.Tol ? GW.Tol.minBacklash(g) : 0; if(mb > g.backlash) G().set(g, 'backlash', +mb.toFixed(3)); G().set(g, 'metal', 0.3); G().set(g, 'rough', 0.45); });
    return made;
  };
});
/* ---------------- machine tools ---------------- */
const M = 'Machine tools';
/* a three- or four-speed box: motor pair, a countershaft cluster, free-running output gears and a dog collar */
function speedBox(box, teeth, motor, extra){
  const GAP = 22, n = teeth.length;
  const parts = [
    ['spur', pin('Motor pinion', motor[0], { rpm: motor[2] })],
    ['spur', sp('Countershaft wheel', motor[1], { bodyStyle: 'webbed' }), 0, 'm', -90]
  ];
  teeth.forEach((t, k) => parts.push(['spur', sp('Countershaft ' + (k + 1), t[0], { shaftOffset: k ? GAP : 14, x: t[0] < 18 ? 0.4 : 0 }), k ? parts.length - 1 : 1, 's']));
  teeth.forEach((t, k) => parts.push(['spur', sp('Spindle gear ' + (k + 1), t[1], { gearbox: box, gbRole: String(k + 1), finish: 'brass' }), 2 + k, 'm', 90]));
  const collar = parts.length;
  parts.push(['spur', sp('Dog collar', 24, { m: 1, thick: 5, bore: 8, gearbox: box, gbRole: 'collar', shaftOffset: 7.1, finish: 'steel' }), 2 + n, 's']);
  extra(parts, collar, GAP * n - 7.1);
  return parts;
}

list.push(
  S(M, 'lathehead', 'Lathe headstock and carriage', 'Three spindle speeds, change gears, leadscrew and carriage rack.', 'Pick a speed in the panel under the picture: the dog collar slides and locks one gear to the spindle. The stud gear on the spindle drives the leadscrew through an idler, so the carriage always moves in step with the work.',
    speedBox('Spindle speed', [[20, 40], [30, 30], [40, 20]], [16, 44, 120], (parts, collar, off) => {
      parts.push(['spur', sp('Spindle stud gear', 24, { shaftOffset: off }), collar, 's']);
      const stud = parts.length - 1;
      parts.push(['spur', sp('Change idler', 40), stud, 'm', 0]);
      parts.push(['spur', sp('Leadscrew gear', 48, { bodyStyle: 'spoked', spokes: 6 }), stud + 1, 'm', -35]);
      parts.push(['spur', sp('Apron pinion', 14, { x: 0.4, shaftOffset: 16, thick: 10 }), stud + 2, 's']);
      parts.push(['rack', { name: 'Carriage rack', z: 24, thick: 10 }, stud + 3, 'm', -90]);
    })),
  S(M, 'millhead', 'Mill spindle gearbox (4 speeds)', 'Four ratios feed a vertical spindle and its cutter.', 'All four pairs stay in mesh and share one center distance (their teeth add up to 64). The collar picks which gear turns the spindle, and the cutter on the end of it runs at that speed.',
    speedBox('Spindle speed', [[20, 44], [26, 38], [32, 32], [40, 24]], [18, 40, 300], (parts, collar, off) => {
      parts.push(['helical', { name: 'End mill', z: 8, x: 0.4, helix: 35, m: 1.5, thick: 34, bore: 0, shaftOffset: off + 12, finish: 'steel' }, collar, 's']);
    })),
  S(M, 'lathefeed', 'Lathe quick-change feed box', 'Three feeds from the spindle to the feed shaft.', 'The same selector idea on a small scale: choose a pair in the panel and the leadscrew turns slower or faster against the spindle, which changes how far the tool moves each revolution.',
    speedBox('Feed rate', [[16, 32], [20, 28], [24, 24]], [20, 40, 90], (parts, collar, off) => {
      parts.push(['worm', { name: 'Leadscrew', starts: 2, wormDia: 20, thick: 90, bore: 0, shaftOffset: off + 45 }, collar, 's']);
    })),
  S(M, 'millfeed', 'Mill table feed (worm and rack)', 'Two feed rates, a worm reduction and a moving table.', 'The feed motor goes through a two-speed selector, then a worm gives a large reduction and stops the cutting force from pushing the table back. A pinion on the worm wheel shaft drives the table rack.',
    speedBox('Table feed', [[18, 30], [28, 20]], [16, 32, 200], (parts, collar, off) => {
      parts.push(['worm', { name: 'Feed worm', starts: 2, wormDia: 18, thick: 34, bore: 0, shaftOffset: off + 30 }, collar, 's']);
      const w = parts.length - 1;
      parts.push(['wormwheel', { name: 'Worm wheel', z: 30 }, w, 'm', 0]);
      parts.push(['spur', pin('Table pinion', 14, { shaftOffset: 20, thick: 12 }), w + 1, 's']);
      parts.push(['rack', { name: 'Table rack', z: 30, thick: 12 }, w + 2, 'm', -90]);
    }))
);

const at = GW.Presets.findIndex(p => p.id === 'showcase');
GW.Presets.splice(at, 0, ...list);
GW.Presets.EXTRA = new Set(list.map(p => p.id));
})();
