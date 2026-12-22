/** ALBA utility build. Run from the repository root. */
module.exports = {
  content:['./index.html','./assets/alba.js'],
  theme:{extend:{
    fontFamily:{sans:['Inter','-apple-system','BlinkMacSystemFont','sans-serif'],alba:['Bodoni Moda','Didot','Playfair Display','Georgia','serif'],litterature:['Cormorant Garamond','Times New Roman','serif']},
    colors:{stoneBg:'#FAFAFA',brandBg:'#EBDEC5',brandBorder:'#DFCDAE',ink:'#18181B',muted:'#71717A',sand:'#B77A5F',sandLight:'#FDF6F3',borderSubtle:'#E4E4E7'}
  }},
  safelist:['hidden','flex','grid','block','opacity-50','ring-2','ring-sand','bg-sandLight','bg-ink','text-white','text-muted','text-ink','bg-white','text-sand','bg-sand','border','border-borderSubtle','bg-emerald-50','text-emerald-700']
};
