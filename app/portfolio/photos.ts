// The images live on the portfolio-assets branch of the GitHub repo and are served by jsDelivr.
// The commit is pinned so a cached page never points at changed files.
const CDN = 'https://cdn.jsdelivr.net/gh/aanytimexpress/vantage@d2435797fbae09e4a1ef37d6021fb045cecbdaff/portfolio'

const FILES = [
  '01-Waterfall-in-Green-Valley', '02-Volcano-at-Night', '03-Snowy-Mountain-Village', '04-Canyon-at-Sunset',
  '05-Lighthouse-on-Rocky-Coast', '06-Cherry-Blossom-Park', '07-Bamboo-Forest-Path', '08-Northern-Lights-over-Fjord',
  '09-Hot-Air-Balloons-over-Hills', '10-Camping-Under-Stars', '11-Lavender-Field-at-Dusk', '12-Sunflower-Field',
  '13-Tulip-Garden-Rows', '14-Wheat-Field-Harvest', '15-Vineyard-Hills', '16-Castle-on-a-Hill',
  '17-Windmill-in-Dutch-Fields', '18-Stone-Bridge-over-River', '19-Mountain-Train-Journey', '20-Misty-Forest-Morning',
  '21-Island-Lagoon', '22-Sailboat-at-Sunset', '23-Koi-Pond-Garden', '24-Swan-Lake',
  '25-Tropical-Fish-School', '26-Whale-in-Deep-Sea', '27-Dolphin-Leap', '28-Penguin-Iceberg-Colony',
  '29-Sea-Turtle-Reef', '30-Mangrove-Forest', '31-Eiffel-Tower-Paris', '32-Big-Ben-London',
  '33-Santorini-White-Houses', '34-Venice-Canal', '35-Japanese-Pagoda', '36-Amsterdam-Canal-Houses',
  '37-New-York-Skyline-Night', '38-Golden-Gate-Bridge', '39-Desert-Oasis', '40-Rice-Terraces',
  '41-Tea-Plantation-Hills', '42-Olive-Grove', '43-Cactus-Garden', '44-Snowy-Cabin-in-Woods',
  '45-Hot-Springs-Village', '46-Fresh-Fruit-Basket', '47-Vegetable-Garden-Harvest', '48-Bakery-Bread-Still-Life',
  '49-Tea-Cup-and-Teapot', '50-Citrus-Fruits-and-Juice', '51-Ice-Cream-Summer-Treats', '52-Pizza-Flat-Lay',
  '53-Sushi-Platter', '54-Breakfast-Table-Spread', '55-Honey-and-Bees', '56-Lemon-Orchard',
  '57-Avocado-Toast-Plate', '58-Chocolate-Cake-Slice', '59-Pasta-Bowl-Dinner', '60-Farmers-Market-Stall',
  '61-Flamingo-Lagoon', '62-Owl-in-Oak-Tree', '63-Red-Fox-in-Snow', '64-Deer-in-Meadow',
  '65-Elephant-Savanna', '66-Giraffe-Sunset-Savanna', '67-Panda-Bamboo-Grove', '68-Koala-Eucalyptus-Tree',
  '69-Cat-on-Windowsill', '70-Dog-in-the-Park', '71-Butterfly-Meadow', '72-Fireflies-in-Night-Garden',
  '73-Hummingbird-and-Flowers', '74-Peacock-Display', '75-Pond-Turtle', '76-Spring-Rain-Umbrella',
  '77-Summer-Picnic-Blanket', '78-Winter-Ski-Slope', '79-Christmas-Tree-and-Gifts', '80-Halloween-Pumpkins',
  '81-Easter-Eggs-Garden', '82-Festival-Lanterns-Night', '83-Rainy-City-Street', '84-Snowman-in-Garden',
  '85-Harvest-Moon-Lanterns', '86-Vintage-Bicycle-in-Park', '87-Books-and-Reading-Nook', '88-Guitar-and-Music-Notes',
  '89-Camera-Travel-Flat-Lay', '90-Paper-Planes-in-Sky', '91-Kite-Flying-Day', '92-Ferris-Wheel-Fairground',
  '93-Carousel-at-Fairground', '94-Greenhouse-Plants', '95-Wind-Turbines-Green-Hills', '96-Solar-Panels-Meadow',
  '97-Rocket-Launch', '98-Comet-over-Mountains', '99-Underwater-Kelp-Forest', '100-Stargazing-Telescope-Hill',
]

// Theme by number, in the order the set was made.
export const THEMES = [
  { id: 'all', name: 'All' },
  { id: 'landscapes', name: 'Landscapes', to: 20 },
  { id: 'water', name: 'Ocean & water', to: 30 },
  { id: 'travel', name: 'Travel & places', to: 45 },
  { id: 'food', name: 'Food', to: 60 },
  { id: 'animals', name: 'Animals', to: 75 },
  { id: 'seasons', name: 'Seasons & holidays', to: 85 },
  { id: 'life', name: 'Life & ideas', to: 100 },
]

export const PHOTOS = FILES.map(file => {
  const n = parseInt(file, 10)
  return {
    file,
    n,
    title: file.replace(/^\d+-/, '').replace(/-/g, ' '),
    theme: THEMES.find(t => t.to && n <= t.to)!.id,
    thumb: `${CDN}/thumb/${file}.webp`,
    full: `${CDN}/full/${file}.webp`,
  }
})
