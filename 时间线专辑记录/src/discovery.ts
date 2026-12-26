import type { Album } from './model.ts'

function makeAlbum(
  collectionId: number,
  title: string,
  artist: string,
  releaseDate: string,
  slug: string,
  cover: string,
): Album {
  return {
    id: `itunes-${collectionId}`,
    collectionId,
    country: 'US',
    title,
    artist,
    releaseDate,
    storeUrl: `https://music.apple.com/us/album/${slug}/${collectionId}?uo=4`,
    artwork: `https://is1-ssl.mzstatic.com/image/thumb/${cover}/1000x1000bb.jpg`,
    addedAt: '',
    finishedOn: '',
    rating: 0,
    review: '',
    tracks: [],
  }
}

// 仅供浏览。录入时通过 iTunes 读取完整曲目，并记录实际添加时间。
export const discovery: Album[] = [
  makeAlbum(
    268443092, 'Kind of Blue', 'Miles Davis', '1959-08-17', 'kind-of-blue',
    'Music/7f/9f/d6/mzi.vtnaewef.jpg',
  ),
  makeAlbum(
    1441164426, 'Abbey Road (Remastered)', 'The Beatles', '1969-09-26', 'abbey-road-remastered',
    'Music112/v4/df/db/61/dfdb615d-47f8-06e9-9533-b96daccc029f/18UMGIM31076.rgb.jpg',
  ),
  makeAlbum(
    1065973699, 'The Dark Side of the Moon', 'Pink Floyd', '1973-03-01', 'the-dark-side-of-the-moon',
    'Music221/v4/3e/76/b0/3e76b0e3-762b-2286-a019-8afb19cee541/886445635829.jpg',
  ),
  makeAlbum(
    1556921230, 'loveless', 'my bloody valentine', '1991-11-04', 'loveless',
    'Music221/v4/4c/e1/51/4ce15131-7ac5-daf5-bf62-0202f27d691d/887830015998.png',
  ),
  makeAlbum(
    1122782080, 'Parachutes', 'Coldplay', '2000-07-10', 'parachutes',
    'Music221/v4/f5/93/8c/f5938c49-964c-31d1-4b33-78b634f71fb7/190295978075.jpg',
  ),
  makeAlbum(
    1440856219, 'Back to Black', 'Amy Winehouse', '2006-10-27', 'back-to-black',
    'Music112/v4/cf/3f/09/cf3f0994-980d-d8ed-088d-ae89af256b73/15UMGIM24224.rgb.jpg',
  ),
  makeAlbum(
    1109714933, 'In Rainbows', 'Radiohead', '2007-10-10', 'in-rainbows',
    'Music126/v4/dd/50/c7/dd50c790-99ac-d3d0-5ab8-e3891fb8fd52/634904032463.png',
  ),
  makeAlbum(
    1122773394, 'Viva La Vida or Death and All His Friends', 'Coldplay', '2008-06-12',
    'viva-la-vida-or-death-and-all-his-friends',
    'Music115/v4/52/aa/85/52aa851f-15b7-6322-f91f-df84b15b7b19/190295978044.jpg',
  ),
  makeAlbum(
    1252757950, 'The Suburbs', 'Arcade Fire', '2010-08-02', 'the-suburbs',
    'Music124/v4/ea/9f/1a/ea9f1ab0-4cac-c925-590d-14461f676912/886446576510.jpg',
  ),
  makeAlbum(
    617154241, 'Random Access Memories', 'Daft Punk', '2013-05-17', 'random-access-memories',
    'Music115/v4/e8/43/5f/e8435ffa-b6b9-b171-40ab-4ff3959ab661/886443919266.jpg',
  ),
  makeAlbum(
    1497230760, 'The Slow Rush', 'Tame Impala', '2020-02-14', 'the-slow-rush',
    'Music115/v4/65/e3/e7/65e3e740-b69f-f5cb-f2e6-7dedb5265ac9/19UMGIM96748.rgb.jpg',
  ),
  makeAlbum(
    1499385848, 'After Hours', 'The Weeknd', '2020-03-20', 'after-hours',
    'Music125/v4/2b/b9/fe/2bb9fef5-d7f3-8345-25a9-db0e79fde4e4/20UMGIM11048.rgb.jpg',
  ),
  makeAlbum(
    1739659134, 'HIT ME HARD AND SOFT', 'Billie Eilish', '2024-05-17', 'hit-me-hard-and-soft',
    'Music211/v4/92/9f/69/929f69f1-9977-3a44-d674-11f70c852d1b/24UMGIM36186.rgb.jpg',
  ),
]
