import physics from '../src/ballistics.js'
import courtWorld from '../src/world.js'
import Football from '../src/football.js'
export const World=courtWorld({...physics,Football})
