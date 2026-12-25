    window.UNIFIED_CORPUS_MAP_ENABLED = true;

    const NEWS_DATA = (() => {
      const raw = window.NEWS_DASHBOARD_DATA;
      // Tag news items cleanly with corpus='news'
      const tagList = (arr) => (arr || []).map(a => ({ ...a, corpus: 'news' }));
      return {
        ...raw,
        locations: (raw.locations || []).map(l => ({ ...l, news_count: l.total_count, policy_count: 0, news_loc: l, policy_loc: null, articles: tagList(l.articles) })),
        nationwide: raw.nationwide ? { ...raw.nationwide, articles: tagList(raw.nationwide.articles) } : { total_count: 0, years: {}, gov_levels: {}, categories: {}, articles: [] },
        multi_city: raw.multi_city ? {
          ...raw.multi_city,
          articles: tagList(raw.multi_city.articles),
          locations: (raw.multi_city.locations || []).map(l => ({ ...l, news_count: l.total_count, policy_count: 0, news_loc: l, policy_loc: null, articles: tagList(l.articles) })),
        } : { total_count: 0, years: {}, gov_levels: {}, categories: {}, articles: [], locations: [] },
      };
    })();

    const POLICY_DATA = (() => {
      const p = window.POLICY_DASHBOARD_DATA || { all_years: [], locations: [], nationwide: { total_count: 0, years: {}, gov_levels: {}, categories: {}, articles: [] }, multi_city: { total_count: 0, years: {}, gov_levels: {}, categories: {}, articles: [], locations: [] }, metadata: { total_sources: 0, localized_sources: 0, nationwide_sources: 0, multi_city_sources: 0, unique_locations: 0, year_range: '', gov_counts: {} } };
      return {
        ...p,
        measures: NEWS_DATA.measures,
        database: NEWS_DATA.database,
        keyword_audit: NEWS_DATA.keyword_audit,
        outside_codebook: NEWS_DATA.outside_codebook,
        locations: (p.locations || []).map(l => ({ ...l, news_count: 0, policy_count: l.total_count, news_loc: null, policy_loc: l })),
        multi_city: p.multi_city ? {
          ...p.multi_city,
          locations: (p.multi_city.locations || []).map(l => ({ ...l, news_count: 0, policy_count: l.total_count, news_loc: null, policy_loc: l })),
        } : { total_count: 0, years: {}, gov_levels: {}, categories: {}, articles: [], locations: [] },
      };
    })();

    function mergeCountMaps(a, b) {
      const out = { ...(a || {}) };
      Object.entries(b || {}).forEach(([k, v]) => { out[k] = (out[k] || 0) + v; });
      return out;
    }

    function mergeLocationLists(nList, pList) {
      const byName = new Map();
      (nList || []).forEach(l => {
        byName.set(l.name, {
          name: l.name,
          lat: l.lat,
          lon: l.lon,
          total_count: l.total_count,
          news_count: l.total_count,
          policy_count: 0,
          news_loc: l,
          policy_loc: null,
          years: { ...(l.years || {}) },
          gov_levels: { ...(l.gov_levels || {}) },
          categories: { ...(l.categories || {}) },
          articles: [...(l.articles || [])],
        });
      });
      (pList || []).forEach(l => {
        if (!byName.has(l.name)) {
          byName.set(l.name, {
            name: l.name,
            lat: l.lat,
            lon: l.lon,
            total_count: l.total_count,
            news_count: 0,
            policy_count: l.total_count,
            news_loc: null,
            policy_loc: l,
            years: { ...(l.years || {}) },
            gov_levels: { ...(l.gov_levels || {}) },
            categories: { ...(l.categories || {}) },
            articles: [...(l.articles || [])],
          });
        } else {
          const cur = byName.get(l.name);
          cur.total_count += l.total_count;
          cur.policy_count = l.total_count;
          cur.policy_loc = l;
          cur.years = mergeCountMaps(cur.years, l.years);
          cur.gov_levels = mergeCountMaps(cur.gov_levels, l.gov_levels);
          cur.categories = mergeCountMaps(cur.categories, l.categories);
          cur.articles = [...cur.articles, ...(l.articles || [])];
        }
      });
      return Array.from(byName.values()).sort((a, b) => b.total_count - a.total_count || a.name.localeCompare(b.name));
    }

    const COMBINED_DATA = (() => {
      const allYears = Array.from(new Set([...(NEWS_DATA.all_years || []), ...(POLICY_DATA.all_years || [])])).sort();
      const mergedLocs = mergeLocationLists(NEWS_DATA.locations, POLICY_DATA.locations);
      const mergedMcLocs = mergeLocationLists(NEWS_DATA.multi_city?.locations, POLICY_DATA.multi_city?.locations);
      const govCounts = mergeCountMaps(NEWS_DATA.metadata?.gov_counts, POLICY_DATA.metadata?.gov_counts);
      return {
        ...NEWS_DATA,
        all_years: allYears,
        locations: mergedLocs,
        nationwide: {
          total_count: (NEWS_DATA.nationwide?.total_count || 0) + (POLICY_DATA.nationwide?.total_count || 0),
          years: mergeCountMaps(NEWS_DATA.nationwide?.years, POLICY_DATA.nationwide?.years),
          gov_levels: mergeCountMaps(NEWS_DATA.nationwide?.gov_levels, POLICY_DATA.nationwide?.gov_levels),
          categories: mergeCountMaps(NEWS_DATA.nationwide?.categories, POLICY_DATA.nationwide?.categories),
          articles: [...(NEWS_DATA.nationwide?.articles || []), ...(POLICY_DATA.nationwide?.articles || [])],
        },
        multi_city: {
          total_count: (NEWS_DATA.multi_city?.total_count || 0) + (POLICY_DATA.multi_city?.total_count || 0),
          years: mergeCountMaps(NEWS_DATA.multi_city?.years, POLICY_DATA.multi_city?.years),
          gov_levels: mergeCountMaps(NEWS_DATA.multi_city?.gov_levels, POLICY_DATA.multi_city?.gov_levels),
          categories: mergeCountMaps(NEWS_DATA.multi_city?.categories, POLICY_DATA.multi_city?.categories),
          articles: [...(NEWS_DATA.multi_city?.articles || []), ...(POLICY_DATA.multi_city?.articles || [])],
          locations: mergedMcLocs,
        },
        metadata: {
          total_sources: (NEWS_DATA.metadata?.total_sources || 0) + (POLICY_DATA.metadata?.total_sources || 0),
          localized_sources: (NEWS_DATA.metadata?.localized_sources || 0) + (POLICY_DATA.metadata?.localized_sources || 0),
          nationwide_sources: (NEWS_DATA.metadata?.nationwide_sources || 0) + (POLICY_DATA.metadata?.nationwide_sources || 0),
          multi_city_sources: (NEWS_DATA.metadata?.multi_city_sources || 0) + (POLICY_DATA.metadata?.multi_city_sources || 0),
          unique_locations: mergedLocs.length,
          year_range: allYears.length ? `${allYears[0]} - ${allYears[allYears.length - 1]}` : '',
          gov_counts: govCounts,
        },
      };
    })();

    let activeCorpus = (() => {
      const q = new URLSearchParams(window.location.search).get('corpus');
      return (q === 'news' || q === 'policy' || q === 'all') ? q : 'all';
    })();

    function corpusDataset(mode) {
      if (mode === 'news') return NEWS_DATA;
      if (mode === 'policy') return POLICY_DATA;
      return COMBINED_DATA;
    }

    // Global Data Payload active for current corpus mode
    let DATA = corpusDataset(activeCorpus);

    let activeYearIndex = DATA.all_years.length; // Default to 'All Years' (last index)
    let isCumulativeMode = false;
    let isPlaying = false;
    let playInterval = null;
    let selectedLocation = null;
    let selectedCountyFips = null;
    let hoveredCountyFips = null;
    let isNationwideSelected = false;
    let isMultiCityMode = false;

    function getActiveMapLocations() {
      if (isMultiCityMode && DATA.multi_city && Array.isArray(DATA.multi_city.locations)) {
        return DATA.multi_city.locations;
      }
      return (DATA && DATA.locations) ? DATA.locations : [];
    }

    function getScopeCorpusNoun() {
      if (activeCorpus === 'policy') return 'policy measures';
      if (activeCorpus === 'news') return 'news articles';
      return 'news & policy records';
    }

    function resetPlaceDetailsPrompt() {
      const badge = document.getElementById('loc-badge-count');
      if (badge) {
        badge.textContent = 'Select a place';
        badge.className = 'text-xs font-bold text-[#002676]';
      }
      const detailDiv = document.getElementById('location-detail-content');
      if (detailDiv) {
        detailDiv.innerHTML = '<p class="text-[#5F5D58] py-8 text-center">Click any marker or county on the map, or any place under Most Active Places, to view its records here.</p>';
      }
    }

    function syncScopeToggleButtons() {
      const localBtn = document.getElementById('scope-btn-local');
      const mcBtn = document.getElementById('scope-btn-multicity');
      const nwBtn = document.getElementById('scope-btn-national');
      const modeBadge = document.getElementById('map-mode-badge');

      const activeScope = isMultiCityMode ? 'multicity' : isNationwideSelected ? 'national' : 'local';
      if (localBtn) localBtn.classList.toggle('active', activeScope === 'local');
      if (mcBtn) mcBtn.classList.toggle('active', activeScope === 'multicity');
      if (nwBtn) nwBtn.classList.toggle('active', activeScope === 'national');

      if (modeBadge) {
        if (isMultiCityMode) {
          modeBadge.className = 'px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/40';
          modeBadge.textContent = 'Multi-City Coverage';
        } else if (isNationwideSelected) {
          modeBadge.className = 'px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-500/20 text-sky-300 border border-sky-500/40';
          modeBadge.textContent = 'National & Platform-Wide';
        } else {
          modeBadge.className = 'px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-800 text-slate-300 border border-slate-700';
          modeBadge.textContent = 'Local & State';
        }
      }
    }

    function setScopeMode(mode) {
      if (mode === 'multicity') {
        isMultiCityMode = true;
        isNationwideSelected = false;
        setNationwideHighlight(false);
      } else if (mode === 'national') {
        isMultiCityMode = false;
        isNationwideSelected = true;
        setNationwideHighlight(true);
      } else {
        isMultiCityMode = false;
        isNationwideSelected = false;
        setNationwideHighlight(false);
      }
      selectedLocation = null;
      selectedCountyFips = null;
      syncScopeToggleButtons();
      updateNationwideHud();
      renderMap();
      renderLeaderboard();

      const noun = getScopeCorpusNoun();
      const year = getActiveYear();

      if (isMultiCityMode && DATA.multi_city) {
        const mc = DATA.multi_city;
        let articles = mc.articles || [];
        if (year !== 'ALL') {
          articles = isCumulativeMode ? articles.filter(a => a.year <= year) : articles.filter(a => a.year === year);
        }
        const badge = document.getElementById('loc-badge-count');
        badge.textContent = `${articles.length} Multi-City`;
        badge.className = 'text-xs font-bold text-[#92400e] bg-[#FEF7E0] px-2.5 py-0.5 rounded-full border border-[#FDB515]/50';
        const detailDiv = document.getElementById('location-detail-content');
        detailDiv.innerHTML = `
          <div class="bg-[#FEF7E0] border border-[#FDB515]/50 rounded-lg p-3 text-xs mb-3">
            <div class="font-bold text-[#002676]">Multi-City Coverage</div>
            <p class="text-[#5F5D58] mt-1">Map pins and Most Active Places show places mentioned inside multi-city ${noun} (without double-counting single-place totals).</p>
          </div>
        `;
        articles.forEach(art => appendArticleCard(detailDiv, art));
      } else if (isNationwideSelected && DATA.nationwide) {
        const nw = DATA.nationwide;
        let articles = nw.articles || [];
        if (year !== 'ALL') {
          articles = isCumulativeMode ? articles.filter(a => a.year <= year) : articles.filter(a => a.year === year);
        }
        const badge = document.getElementById('loc-badge-count');
        badge.textContent = `${articles.length} National`;
        badge.className = 'text-xs font-bold text-[#002676] bg-white px-2.5 py-0.5 rounded-full border border-[#E7E4DF]';
        const detailDiv = document.getElementById('location-detail-content');
        detailDiv.innerHTML = `
          <div class="bg-white border border-[#E7E4DF] rounded-lg p-3 text-xs mb-3">
            <div class="font-bold text-[#002676]">National &amp; Platform-Wide</div>
            <p class="text-[#5F5D58] mt-1">U.S.-wide ${noun} with no single city or state (e.g., federal rules or platform-wide updates).</p>
          </div>
        `;
        if (articles.length === 0) {
          detailDiv.innerHTML += `<div class="text-[#5F5D58] text-center py-6">No national ${noun} dated ${year}.</div>`;
        } else {
          articles.forEach(art => appendArticleCard(detailDiv, art));
        }
      } else {
        resetPlaceDetailsPrompt();
      }
    }

    function toggleMultiCityMode() {
      setScopeMode(isMultiCityMode ? 'local' : 'multicity');
    }
    let zoomBehavior = null;
    let currentZoomK = 1.0;
    let usAtlasData = null;

    // Standard State FIPS Code Dictionary
    const STATE_FIPS_MAP = {
      "01": "AL", "02": "AK", "04": "AZ", "05": "AR", "06": "CA",
      "08": "CO", "09": "CT", "10": "DE", "11": "DC", "12": "FL",
      "13": "GA", "15": "HI", "16": "ID", "17": "IL", "18": "IN",
      "19": "IA", "20": "KS", "21": "KY", "22": "LA", "23": "ME",
      "24": "MD", "25": "MA", "26": "MI", "27": "MN", "28": "MS",
      "29": "MO", "30": "MT", "31": "NE", "32": "NV", "33": "NH",
      "34": "NJ", "35": "NM", "36": "NY", "37": "NC", "38": "ND",
      "39": "OH", "40": "OK", "41": "OR", "42": "PA", "44": "RI",
      "45": "SC", "46": "SD", "47": "TN", "48": "TX", "49": "UT",
      "50": "VT", "51": "VA", "53": "WA", "54": "WV", "55": "WI",
      "56": "WY", "72": "PR"
    };

    const STATE_NAME_MAP = {
      "AL": "Alabama", "AK": "Alaska", "AZ": "Arizona", "AR": "Arkansas", "CA": "California",
      "CO": "Colorado", "CT": "Connecticut", "DE": "Delaware", "DC": "District of Columbia",
      "FL": "Florida", "GA": "Georgia", "HI": "Hawaii", "ID": "Idaho", "IL": "Illinois",
      "IN": "Indiana", "IA": "Iowa", "KS": "Kansas", "KY": "Kentucky", "LA": "Louisiana",
      "ME": "Maine", "MD": "Maryland", "MA": "Massachusetts", "MI": "Michigan", "MN": "Minnesota",
      "MS": "Mississippi", "MO": "Missouri", "MT": "Montana", "NE": "Nebraska", "NV": "Nevada",
      "NH": "New Hampshire", "NJ": "New Jersey", "NM": "New Mexico", "NY": "New York",
      "NC": "North Carolina", "ND": "North Dakota", "OH": "Ohio", "OK": "Oklahoma", "OR": "Oregon",
      "PA": "Pennsylvania", "RI": "Rhode Island", "SC": "South Carolina", "SD": "South Dakota",
      "TN": "Tennessee", "TX": "Texas", "UT": "Utah", "VT": "Vermont", "VA": "Virginia",
      "WA": "Washington", "WV": "West Virginia", "WI": "Wisconsin", "WY": "Wyoming"
    };

    // City to County & FIPS mapping for empirical routing policy locations
    const CITY_TO_COUNTY = {
      "Leonia, NJ": { fips: ["34003"], county: "Bergen County, NJ" },
      "Mantoloking, NJ": { fips: ["34029"], county: "Ocean County, NJ" },
      "Newark, NJ": { fips: ["34013"], county: "Essex County, NJ" },
      "Trenton, NJ": { fips: ["34021"], county: "Mercer County, NJ" },
      "Los Angeles, CA": { fips: ["06037"], county: "Los Angeles County, CA" },
      "San Francisco, CA": { fips: ["06075"], county: "San Francisco County, CA" },
      "San Jose, CA": { fips: ["06085"], county: "Santa Clara County, CA" },
      "Silicon Valley, CA": { fips: ["06085", "06081"], county: "Santa Clara & San Mateo Counties, CA" },
      "Oakland, CA": { fips: ["06001"], county: "Alameda County, CA" },
      "Sacramento, CA": { fips: ["06067"], county: "Sacramento County, CA" },
      "San Diego, CA": { fips: ["06073"], county: "San Diego County, CA" },
      "Fresno, CA": { fips: ["06019"], county: "Fresno County, CA" },
      "Davis, CA": { fips: ["06113"], county: "Yolo County, CA" },
      "Austin, TX": { fips: ["48453"], county: "Travis County, TX" },
      "Dallas, TX": { fips: ["48113"], county: "Dallas County, TX" },
      "Fort Worth, TX": { fips: ["48439"], county: "Tarrant County, TX" },
      "Arlington, TX": { fips: ["48439"], county: "Tarrant County, TX" },
      "Houston, TX": { fips: ["48201"], county: "Harris County, TX" },
      "San Antonio, TX": { fips: ["48029"], county: "Bexar County, TX" },
      "Amarillo, TX": { fips: ["48375", "48381"], county: "Potter & Randall Counties, TX" },
      "New York City, NY": { fips: ["36061", "36047", "36081", "36005", "36085"], county: "New York City (5 Boroughs), NY" },
      "Albany, NY": { fips: ["36001"], county: "Albany County, NY" },
      "Chicago, IL": { fips: ["17031"], county: "Cook County, IL" },
      "Evanston, IL": { fips: ["17031"], county: "Cook County, IL" },
      "Naperville, IL": { fips: ["17043"], county: "DuPage County, IL" },
      "Springfield, IL": { fips: ["17167"], county: "Sangamon County, IL" },
      "Atlanta, GA": { fips: ["13121", "13089"], county: "Fulton & DeKalb Counties, GA" },
      "Fulton County, GA": { fips: ["13121"], county: "Fulton County, GA" },
      "Boston, MA": { fips: ["25025"], county: "Suffolk County, MA" },
      "Seattle, WA": { fips: ["53033"], county: "King County, WA" },
      "Spokane, WA": { fips: ["53063"], county: "Spokane County, WA" },
      "Miami, FL": { fips: ["12086"], county: "Miami-Dade County, FL" },
      "Miami-Dade County, FL": { fips: ["12086"], county: "Miami-Dade County, FL" },
      "Coral Gables, FL": { fips: ["12086"], county: "Miami-Dade County, FL" },
      "Jacksonville, FL": { fips: ["12031"], county: "Duval County, FL" },
      "Tampa, FL": { fips: ["12057"], county: "Hillsborough County, FL" },
      "Tallahassee, FL": { fips: ["12073"], county: "Leon County, FL" },
      "Philadelphia, PA": { fips: ["42101"], county: "Philadelphia County, PA" },
      "Pittsburgh, PA": { fips: ["42003"], county: "Allegheny County, PA" },
      "Harrisburg, PA": { fips: ["42043"], county: "Dauphin County, PA" },
      "Lancaster, PA": { fips: ["42071"], county: "Lancaster County, PA" },
      "Phoenix, AZ": { fips: ["04013"], county: "Maricopa County, AZ" },
      "Denver, CO": { fips: ["08031"], county: "Denver County, CO" },
      "Colorado Springs, CO": { fips: ["08041"], county: "El Paso County, CO" },
      "Detroit, MI": { fips: ["26163"], county: "Wayne County, MI" },
      "Midland, MI": { fips: ["26111"], county: "Midland County, MI" },
      "Sanford, MI": { fips: ["26111"], county: "Midland County, MI" },
      "Mount Prospect, IL": { fips: ["17031"], county: "Cook County, IL" },
      "San Bruno, CA": { fips: ["06081"], county: "San Mateo County, CA" },
      "Berkeley, CA": { fips: ["06001"], county: "Alameda County, CA" },
      "Peachtree Corners, GA": { fips: ["13135"], county: "Gwinnett County, GA" },
      "Ridgefield, CT": { fips: ["09001"], county: "Fairfield County, CT" },
      "Saint Paul, MN": { fips: ["27123"], county: "Ramsey County, MN" },
      "Saint Louis, MO": { fips: ["29510", "29889"], county: "St. Louis City & County, MO" },
      "Kansas City, MO": { fips: ["29095", "29047"], county: "Jackson & Clay Counties, MO" },
      "Raleigh, NC": { fips: ["37183"], county: "Wake County, NC" },
      "Cary, NC": { fips: ["37183"], county: "Wake County, NC" },
      "Charlotte, NC": { fips: ["37119"], county: "Mecklenburg County, NC" },
      "Greensboro, NC": { fips: ["37081"], county: "Guilford County, NC" },
      "Asheville, NC": { fips: ["37021"], county: "Buncombe County, NC" },
      "Nashville, TN": { fips: ["47037"], county: "Davidson County, TN" },
      "Knoxville, TN": { fips: ["47093"], county: "Knox County, TN" },
      "Norfolk, VA": { fips: ["51710"], county: "Norfolk City, VA" },
      "Virginia Beach, VA": { fips: ["51810"], county: "Virginia Beach City, VA" },
      "Richmond, VA": { fips: ["51760"], county: "Richmond City, VA" },
      "Loudoun County, VA": { fips: ["51107"], county: "Loudoun County, VA" },
      "Washington, DC": { fips: ["11001"], county: "District of Columbia" },
      "District of Columbia": { fips: ["11001"], county: "District of Columbia" },
      "Baltimore, MD": { fips: ["24510"], county: "Baltimore City, MD" },
      "Columbus, OH": { fips: ["39049"], county: "Franklin County, OH" },
      "Toledo, OH": { fips: ["39095"], county: "Lucas County, OH" },
      "Milwaukee, WI": { fips: ["55079"], county: "Milwaukee County, WI" },
      "Salt Lake City, UT": { fips: ["49035"], county: "Salt Lake County, UT" },
      "Portland, OR": { fips: ["41051"], county: "Multnomah County, OR" },
      "Albuquerque, NM": { fips: ["35001"], county: "Bernalillo County, NM" },
      "Santa Fe, NM": { fips: ["35049"], county: "Santa Fe County, NM" },
      "Reno, NV": { fips: ["32031"], county: "Washoe County, NV" },
      "Carson City, NV": { fips: ["32510"], county: "Carson City, NV" },
      "Boise, ID": { fips: ["16001"], county: "Ada County, ID" },
      "Hartford, CT": { fips: ["09003"], county: "Hartford County, CT" },
      "Bridgeport, CT": { fips: ["09001"], county: "Fairfield County, CT" },
      "Fairfield, CT": { fips: ["09001"], county: "Fairfield County, CT" },
      "New Haven, CT": { fips: ["09009"], county: "New Haven County, CT" },
      "Providence, RI": { fips: ["44007"], county: "Providence County, RI" },
      "Dover, DE": { fips: ["10001"], county: "Kent County, DE" },
      "Baton Rouge, LA": { fips: ["22033"], county: "East Baton Rouge Parish, LA" },
      "Louisville, KY": { fips: ["21111"], county: "Jefferson County, KY" },
      "Lexington, KY": { fips: ["21067"], county: "Fayette County, KY" },
      "Des Moines, IA": { fips: ["19153"], county: "Polk County, IA" },
      "Davenport, IA": { fips: ["19163"], county: "Scott County, IA" },
      "Lincoln, NE": { fips: ["31109"], county: "Lancaster County, NE" },
      "Sioux Falls, SD": { fips: ["46099"], county: "Minnehaha County, SD" },
      "Montgomery, AL": { fips: ["01101"], county: "Montgomery County, AL" },
      "Augusta, ME": { fips: ["23011"], county: "Kennebec County, ME" },
      "Anchorage, AK": { fips: ["02020"], county: "Anchorage Municipality, AK" },
      "Ferguson, MO": { fips: ["29889"], county: "St. Louis County, MO" },
      "Sandy Springs, GA": { fips: ["13121"], county: "Fulton County, GA" },
      "Mount Prospect, IL": { fips: ["17031"], county: "Cook County, IL" },
      "Chesapeake, VA": { fips: ["51550"], county: "Chesapeake City, VA" },
      "Wheaton, IL": { fips: ["17043"], county: "DuPage County, IL" },
      "Rochester, NY": { fips: ["36055"], county: "Monroe County, NY" },
      "Buffalo, NY": { fips: ["36029"], county: "Erie County, NY" },
      "Las Vegas, NV": { fips: ["32003"], county: "Clark County, NV" },
      "Minneapolis, MN": { fips: ["27053"], county: "Hennepin County, MN" },
      "Fort Lauderdale, FL": { fips: ["12011"], county: "Broward County, FL" },
      "Roanoke, VA": { fips: ["51770"], county: "Roanoke City, VA" },
      "Salem, OR": { fips: ["41047", "41053"], county: "Marion & Polk Counties, OR" },
      "Jefferson City, MO": { fips: ["29051"], county: "Cole County, MO" },
      "Oklahoma City, OK": { fips: ["40109"], county: "Oklahoma County, OK" },
      "Grand Junction, CO": { fips: ["08077"], county: "Mesa County, CO" },
      "Tucson, AZ": { fips: ["04019"], county: "Pima County, AZ" },
      "Orlando, FL": { fips: ["12095"], county: "Orange County, FL" },
      "New Orleans, LA": { fips: ["22071"], county: "Orleans Parish, LA" },
      "Plano, TX": { fips: ["48085"], county: "Collin County, TX" },
      "El Paso, TX": { fips: ["48141"], county: "El Paso County, TX" },
      "Tacoma, WA": { fips: ["53053"], county: "Pierce County, WA" },
      "Fort Myers, FL": { fips: ["12071"], county: "Lee County, FL" },
      "Riverside, CA": { fips: ["06065"], county: "Riverside County, CA" },
      "Charleston, SC": { fips: ["45019"], county: "Charleston County, SC" },
      "Honolulu, HI": { fips: ["15003"], county: "Honolulu County, HI" },
      "Cleveland, OH": { fips: ["39035"], county: "Cuyahoga County, OH" },
      "Wichita, KS": { fips: ["20173"], county: "Sedgwick County, KS" },
      "Aspinwall, PA": { fips: ["42003"], county: "Allegheny County, PA" },
      "Albany, GA": { fips: ["13095"], county: "Dougherty County, GA" },
      "Allentown, PA": { fips: ["42077"], county: "Lehigh County, PA" },
      "Annapolis, MD": { fips: ["24003"], county: "Anne Arundel County, MD" },
      "Bangor, ME": { fips: ["23019"], county: "Penobscot County, ME" },
      "Biloxi, MS": { fips: ["28047"], county: "Harrison County, MS" },
      "Cedar Rapids, IA": { fips: ["19113"], county: "Linn County, IA" },
      "Danville, VA": { fips: ["51590"], county: "Danville City, VA" },
      "Daytona Beach, FL": { fips: ["12127"], county: "Volusia County, FL" },
      "Duluth, MN": { fips: ["27137"], county: "St. Louis County, MN" },
      "Erie, PA": { fips: ["42049"], county: "Erie County, PA" },
      "Fargo, ND": { fips: ["38017"], county: "Cass County, ND" },
      "Fort Collins, CO": { fips: ["08069"], county: "Larimer County, CO" },
      "Johnson City, TN": { fips: ["47179"], county: "Washington County, TN" },
      "Little Rock, AR": { fips: ["05119"], county: "Pulaski County, AR" },
      "Madison, WI": { fips: ["55025"], county: "Dane County, WI" },
      "Memphis, TN": { fips: ["47157"], county: "Shelby County, TN" },
      "Nashville, TN": { fips: ["47037"], county: "Davidson County, TN" },
      "Palm Springs, CA": { fips: ["06065"], county: "Riverside County, CA" },
      "Provo, UT": { fips: ["49049"], county: "Utah County, UT" },
      "Topeka, KS": { fips: ["20177"], county: "Shawnee County, KS" },
      "Wilmington, DE": { fips: ["10003"], county: "New Castle County, DE" },
      "Yakima, WA": { fips: ["53077"], county: "Yakima County, WA" },
      // Policy & Shared Jurisdictions FIPS Coverage
      "Alameda County, CA": { fips: ["06001"], county: "Alameda County, CA" },
      "Fremont, CA": { fips: ["06001"], county: "Alameda County, CA" },
      "Hayward, CA": { fips: ["06001"], county: "Alameda County, CA" },
      "Bellevue, WA": { fips: ["53033"], county: "King County, WA" },
      "Everett, WA": { fips: ["53061"], county: "Snohomish County, WA" },
      "Bellingham, WA": { fips: ["53073"], county: "Whatcom County, WA" },
      "Alexandria, VA": { fips: ["51510"], county: "Alexandria City, VA" },
      "Arlington County, VA": { fips: ["51013"], county: "Arlington County, VA" },
      "Fairfax County, VA": { fips: ["51059"], county: "Fairfax County, VA" },
      "Blacksburg, VA": { fips: ["51121"], county: "Montgomery County, VA" },
      "Cambridge, MA": { fips: ["25017"], county: "Middlesex County, MA" },
      "Somerville, MA": { fips: ["25017"], county: "Middlesex County, MA" },
      "Milton, MA": { fips: ["25021"], county: "Norfolk County, MA" },
      "Los Angeles County, CA": { fips: ["06037"], county: "Los Angeles County, CA" },
      "Pasadena, CA": { fips: ["06037"], county: "Los Angeles County, CA" },
      "Long Beach, CA": { fips: ["06037"], county: "Los Angeles County, CA" },
      "Santa Clarita, CA": { fips: ["06037"], county: "Los Angeles County, CA" },
      "Newport Beach, CA": { fips: ["06059"], county: "Orange County, CA" },
      "Los Gatos, CA": { fips: ["06085"], county: "Santa Clara County, CA" },
      "Redwood City, CA": { fips: ["06081"], county: "San Mateo County, CA" },
      "San Mateo, CA": { fips: ["06081"], county: "San Mateo County, CA" },
      "San Diego County, CA": { fips: ["06073"], county: "San Diego County, CA" },
      "San Marcos, CA": { fips: ["06073"], county: "San Diego County, CA" },
      "Chula Vista, CA": { fips: ["06073"], county: "San Diego County, CA" },
      "Moreno Valley, CA": { fips: ["06065"], county: "Riverside County, CA" },
      "Santa Rosa, CA": { fips: ["06097"], county: "Sonoma County, CA" },
      "Citrus Heights, CA": { fips: ["06067"], county: "Sacramento County, CA" },
      "Ventura County, CA": { fips: ["06111"], county: "Ventura County, CA" },
      "Denton, TX": { fips: ["48121"], county: "Denton County, TX" },
      "McKinney, TX": { fips: ["48085"], county: "Collin County, TX" },
      "College Station, TX": { fips: ["48041"], county: "Brazos County, TX" },
      "Scottsdale, AZ": { fips: ["04013"], county: "Maricopa County, AZ" },
      "Aurora, CO": { fips: ["08005", "08001"], county: "Arapahoe & Adams Counties, CO" },
      "Breckenridge, CO": { fips: ["08117"], county: "Summit County, CO" },
      "Lake County, IL": { fips: ["17097"], county: "Lake County, IL" },
      "Joliet, IL": { fips: ["17197"], county: "Will County, IL" },
      "Ann Arbor, MI": { fips: ["26161"], county: "Washtenaw County, MI" },
      "Troy, MI": { fips: ["26125"], county: "Oakland County, MI" },
      "Macomb County, MI": { fips: ["26099"], county: "Macomb County, MI" },
      "Minnetonka, MN": { fips: ["27053"], county: "Hennepin County, MN" },
      "Minneapolis–St. Paul, MN": { fips: ["27053", "27123"], county: "Hennepin & Ramsey Counties, MN" },
      "Overland Park, KS": { fips: ["20091"], county: "Johnson County, KS" },
      "White Plains, NY": { fips: ["36119"], county: "Westchester County, NY" },
      "Westchester County, NY": { fips: ["36119"], county: "Westchester County, NY" },
      "Putnam County, NY": { fips: ["36079"], county: "Putnam County, NY" },
      "Rockland County, NY": { fips: ["36087"], county: "Rockland County, NY" },
      "Nassau County, NY": { fips: ["36059"], county: "Nassau County, NY" },
      "Suffolk County, NY": { fips: ["36103"], county: "Suffolk County, NY" },
      "Erie County, NY": { fips: ["36029"], county: "Erie County, NY" },
      "Essex County, NJ": { fips: ["34013"], county: "Essex County, NJ" },
      "Allegheny County, PA": { fips: ["42003"], county: "Allegheny County, PA" },
      "Mifflin County, PA": { fips: ["42087"], county: "Mifflin County, PA" },
      "Montgomery County, MD": { fips: ["24031"], county: "Montgomery County, MD" },
      "Broward County, FL": { fips: ["12011"], county: "Broward County, FL" },
      "Hillsborough County, FL": { fips: ["12057"], county: "Hillsborough County, FL" },
      "Cape Coral, FL": { fips: ["12071"], county: "Lee County, FL" },
      "Chattanooga, TN": { fips: ["47065"], county: "Hamilton County, TN" },
      "Jackson, TN": { fips: ["47113"], county: "Madison County, TN" },
      "Birmingham, AL": { fips: ["01073"], county: "Jefferson County, AL" },
      "Decatur, GA": { fips: ["13089"], county: "DeKalb County, GA" },
      "Winston-Salem, NC": { fips: ["37067"], county: "Forsyth County, NC" },
      "West Linn, OR": { fips: ["41005"], county: "Clackamas County, OR" },
      "Meridian, ID": { fips: ["16001"], county: "Ada County, ID" },
      "Belgrade, MT": { fips: ["30031"], county: "Gallatin County, MT" },
      "St. George, UT": { fips: ["49053"], county: "Washington County, UT" },
      "Multi-City Transit Pilot": { fips: ["32003", "12057"], county: "Clark County, NV & Hillsborough County, FL" },
      "Multi-City AV Pilot": { fips: ["06075", "06037", "04013", "48453", "13121"], county: "Multi-City AV Consortium" },
      "Multi-City Metro Cohort": { fips: ["13121", "25025", "17031", "06037"], county: "Multi-City Metro Cohort" }
    };

    const FIPS_TO_LOCATIONS = {};
    Object.entries(CITY_TO_COUNTY).forEach(([cName, info]) => {
      const fipsArr = Array.isArray(info.fips) ? info.fips : [info.fips];
      fipsArr.forEach(f => {
        if (!FIPS_TO_LOCATIONS[f]) FIPS_TO_LOCATIONS[f] = [];
        if (!FIPS_TO_LOCATIONS[f].includes(cName)) FIPS_TO_LOCATIONS[f].push(cName);
      });
    });

    // Determine the intrinsic governing level for a location matching legend categories
    function getLocationGov(loc) {
      if (!loc || !loc.name) return 'City';
      const name = loc.name;

      if (name.includes('(State)')) return 'State';
      if (name.includes('County')) return 'County';
      if (name.startsWith('Multi-City') || name === 'Silicon Valley, CA') return 'Company';

      const govs = loc.gov_levels || {};
      const countyCnt = (govs['Government: County'] || 0) + (govs['County'] || 0);
      const cityCnt = (govs['Government: City'] || 0) + (govs['City'] || 0);
      const compCnt = govs['Company'] || 0;
      const stateCnt = (govs['Government: State'] || 0) + (govs['State'] || 0);

      if (countyCnt > 0 && cityCnt === 0) return 'County';
      if (compCnt > 0 && cityCnt === 0 && countyCnt === 0 && stateCnt === 0) return 'Company';
      if (stateCnt > 0 && cityCnt === 0 && countyCnt === 0) return 'State';

      return 'City';
    }

    // Color by Governing Level strictly matching map legend
    function getGovColor(gov) {
      if (gov && gov.includes('State')) return '#FDB515';
      if (gov && gov.includes('County')) return '#ffffff';
      if (gov && gov.includes('Company')) return '#626262';
      return '#002676';
    }

    // Helper to evaluate active policy count and metadata for any county FIPS
    function getCountyActivePolicy(fipsCode) {
      const activeYear = getActiveYear();
      const matchedCities = FIPS_TO_LOCATIONS[fipsCode] || [];
      let totalCount = 0;
      let newsCount = 0;
      let policyCount = 0;
      let dominantGov = 'City';
      let dominantColor = '#002676';
      let maxCnt = -1;
      const matchedLocs = [];

      const countFor = (subLoc) => {
        if (!subLoc) return 0;
        if (activeYear === 'ALL') return subLoc.total_count || 0;
        if (isCumulativeMode) {
          return Object.keys(subLoc.years || {}).reduce((acc, yr) => (yr <= activeYear ? acc + subLoc.years[yr] : acc), 0);
        }
        return (subLoc.years && subLoc.years[activeYear]) || 0;
      };

      // Check municipal/county coverage specifically mapped to this county
      if (matchedCities.length > 0) {
        getActiveMapLocations().forEach(loc => {
          if (matchedCities.includes(loc.name)) {
            const cnt = countFor(loc);

            if (cnt > 0) {
              totalCount += cnt;
              if (activeCorpus === 'news') {
                newsCount += cnt;
              } else if (activeCorpus === 'policy') {
                policyCount += cnt;
              } else {
                newsCount += countFor(loc.news_loc);
                policyCount += countFor(loc.policy_loc);
              }
              matchedLocs.push(loc);
              if (cnt > maxCnt) {
                maxCnt = cnt;
                dominantGov = getLocationGov(loc);
              }
            }
          }
        });
      }

      if (newsCount > 0 && policyCount > 0) {
        dominantColor = 'url(#dual-hatch-pattern)';
      } else if (policyCount > 0) {
        dominantColor = '#FDB515';
      } else {
        dominantColor = '#002676';
      }

      return {
        count: totalCount,
        newsCount,
        policyCount,
        topGov: dominantGov,
        color: dominantColor,
        cities: matchedCities,
        locations: matchedLocs
      };
    }

    // Canonical Albers USA Projection matching us-atlas 975x610 viewport
    let albersProjection = null;
    try {
      if (typeof d3 !== 'undefined' && d3.geoAlbersUsa) {
        albersProjection = d3.geoAlbersUsa().scale(1300).translate([487.5, 305]);
      }
    } catch(e) {
      console.warn("D3 projection init:", e);
    }

    function projectCoords(lat, lon) {
      if (albersProjection) {
        const pt = albersProjection([lon, lat]);
        if (pt) return { x: pt[0], y: pt[1] };
      }
      // Fallback projection if point is outside contiguous US (e.g. Alaska)
      const minLon = -125.0, maxLon = -66.0;
      const minLat = 24.0, maxLat = 50.0;
      const x = ((lon - minLon) / (maxLon - minLon)) * 790 + 70;
      const y = ((maxLat - lat) / (maxLat - minLat)) * 490 + 50;
      return { x: Math.max(50, Math.min(925, x)), y: Math.max(40, Math.min(570, y)) };
    }

    // State 2-letter postal code coordinates for labels
    const STATE_CENTROIDS = {
      "WA": [-120.5, 47.4], "OR": [-120.5, 43.9], "CA": [-119.5, 36.8], "NV": [-116.8, 39.3],
      "ID": [-114.6, 44.4], "UT": [-111.7, 39.3], "AZ": [-111.7, 34.3], "MT": [-109.6, 47.1],
      "WY": [-107.5, 43.0], "CO": [-105.5, 39.0], "NM": [-106.0, 34.4], "ND": [-100.5, 47.4],
      "SD": [-100.2, 44.4], "NE": [-99.8, 41.5], "KS": [-98.4, 38.5], "OK": [-97.5, 35.5],
      "TX": [-99.3, 31.5], "MN": [-94.3, 46.3], "IA": [-93.5, 42.0], "MO": [-92.5, 38.4],
      "AR": [-92.4, 34.8], "LA": [-92.0, 31.0], "WI": [-89.8, 44.6], "IL": [-89.2, 40.0],
      "MI": [-84.7, 44.3], "IN": [-86.3, 39.8], "KY": [-85.3, 37.5], "TN": [-86.3, 35.8],
      "MS": [-89.7, 32.7], "AL": [-86.8, 32.8], "GA": [-83.4, 32.7], "FL": [-81.7, 28.1],
      "OH": [-82.8, 40.2], "WV": [-80.6, 38.6], "VA": [-78.9, 37.5], "NC": [-79.4, 35.5],
      "SC": [-80.9, 33.9], "PA": [-77.6, 40.9], "NY": [-75.5, 43.0], "ME": [-69.2, 45.4],
      "VT": [-72.6, 44.1], "NH": [-71.6, 43.7], "MA": [-71.8, 42.2], "CT": [-72.7, 41.6],
      "NJ": [-74.5, 40.1], "MD": [-76.7, 39.0], "DE": [-75.5, 39.0]
    };

    // D3 Zoom Control Functions
    function zoomIn() {
      if (zoomBehavior) {
        d3.select("#us-map-svg").transition().duration(300).call(zoomBehavior.scaleBy, 1.5);
      }
    }

    function zoomOut() {
      if (zoomBehavior) {
        d3.select("#us-map-svg").transition().duration(300).call(zoomBehavior.scaleBy, 0.67);
      }
    }

    function resetZoom() {
      selectedCountyFips = null;
      if (zoomBehavior) {
        d3.select("#us-map-svg").transition().duration(600).ease(d3.easeCubicOut).call(zoomBehavior.transform, d3.zoomIdentity);
      }
    }

    function zoomToCoords(x, y, targetK = 4.8) {
      if (!zoomBehavior) return;
      const width = 975;
      const height = 610;
      const tx = width / 2 - x * targetK;
      const ty = height / 2 - y * targetK;
      d3.select("#us-map-svg").transition()
        .duration(750)
        .ease(d3.easeCubicOut)
        .call(zoomBehavior.transform, d3.zoomIdentity.translate(tx, ty).scale(targetK));
    }

    let fipsFeatureMap = {};

    // Calculate the precise top-center and bounding dimensions of a location's shaded geographic region
    function getLocationRegionGeom(loc) {
      const cInfo = CITY_TO_COUNTY[loc.name];
      if (cInfo && cInfo.fips && usAtlasData) {
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        let sumCentroidX = 0, sumCentroidY = 0, validCentroids = 0;
        let foundAny = false;
        const path = d3.geoPath();
        cInfo.fips.forEach(fips => {
          const feat = fipsFeatureMap[fips];
          if (feat) {
            const bounds = path.bounds(feat);
            if (bounds && bounds[0] && bounds[1]) {
              foundAny = true;
              minX = Math.min(minX, bounds[0][0]);
              minY = Math.min(minY, bounds[0][1]);
              maxX = Math.max(maxX, bounds[1][0]);
              maxY = Math.max(maxY, bounds[1][1]);
            }
            const cent = path.centroid(feat);
            if (cent && !isNaN(cent[0]) && !isNaN(cent[1])) {
              sumCentroidX += cent[0];
              sumCentroidY += cent[1];
              validCentroids++;
            }
          }
        });
        if (foundAny) {
          const width = maxX - minX;
          const height = maxY - minY;
          const cX = validCentroids > 0 ? (sumCentroidX / validCentroids) : ((minX + maxX) / 2);
          const cY = validCentroids > 0 ? (sumCentroidY / validCentroids) : ((minY + maxY) / 2);
          return {
            centerX: cX,
            // Positioned at top-center of the shaded region: upper 20-25% between minY and centroid
            topY: minY + Math.max(2.2, (cY - minY) * 0.45),
            width: width,
            height: height
          };
        }
      }

      // Fallback to projected coordinates if atlas not yet loaded or not mapped to FIPS
      const pt = projectCoords(loc.lat, loc.lon);
      if (pt) {
        return {
          centerX: pt.x,
          topY: pt.y - 8,
          width: 35,
          height: 25
        };
      }
      return null;
    }

    // Dynamic County Region Shading & Bubble Cross-Fading Engine
    function updateCountyShading(k) {
      // Crisp staggered handoff:
      // - Bubbles fade out: 2.2x -> 2.6x
      // - County shading fades in: 2.3x -> 2.8x
      // - Region names fade in after bubbles clear: 2.6x -> 3.0x
      const bubbleOpacity = Math.max(0, Math.min(1, 1 - (k - 2.2) / 0.4));
      const shadeFactor = Math.min(1, Math.max(0, (k - 2.3) / 0.5));

      // 1. Cross-fade point bubbles layer (hide when zoomed into county view)
      const bubbleLayer = d3.select("#map-bubbles-layer");
      const bubbleLabelsLayer = d3.select("#map-bubble-labels-layer");
      bubbleLayer.style("opacity", bubbleOpacity);
      bubbleLabelsLayer.style("opacity", bubbleOpacity);
      bubbleLayer.style("pointer-events", bubbleOpacity <= 0.05 ? "none" : "auto");

      // 2. County shading: Blue = News only, Gold = Policy only, Diagonal Stripes = Both
      d3.selectAll(".county-path").each(function(d) {
        if (!d || !d.id) return;
        const countyEl = d3.select(this);
        const policy = getCountyActivePolicy(d.id);

        if (policy.count > 0 && shadeFactor > 0) {
          const strokeFallback = (policy.newsCount > 0 && policy.policyCount > 0)
            ? "#002676"
            : policy.color;
          countyEl
            .classed("county-shaded-active", true)
            .style("fill", policy.color)
            .style("fill-opacity", 0.78 * shadeFactor)
            .style("stroke", shadeFactor > 0.3 ? strokeFallback : "#b8b8b1")
            .style("stroke-width", `${Math.max(0.4, (1.0 * shadeFactor + 0.3) / k)}px`);
        } else {
          countyEl
            .classed("county-shaded-active", false)
            .style("fill", "#efefeb")
            .style("fill-opacity", 1)
            .style("stroke", "#b8b8b1")
            .style("stroke-width", `${Math.max(0.2, 0.45 / k)}px`);
        }
      });

      // Draw hovered / selected county black outlines ABOVE county & state meshes
      const outlineLayer = d3.select("#map-county-outline-layer");
      if (outlineLayer && !outlineLayer.empty()) {
        outlineLayer.selectAll("path").remove();
        const outlineIds = [];
        if (hoveredCountyFips && hoveredCountyFips !== selectedCountyFips && fipsFeatureMap[hoveredCountyFips]) {
          outlineIds.push({ id: hoveredCountyFips, isSelected: false });
        }
        if (selectedCountyFips && fipsFeatureMap[selectedCountyFips]) {
          outlineIds.push({ id: selectedCountyFips, isSelected: true });
        }
        if (outlineIds.length > 0) {
          const geoPath = d3.geoPath();
          outlineIds.forEach(item => {
            outlineLayer.append("path")
              .datum(fipsFeatureMap[item.id])
              .attr("d", geoPath)
              .style("fill", "none")
              .style("stroke", "#141414")
              .style("stroke-width", item.isSelected ? `${Math.max(0.8, 2.4 / k)}px` : `${Math.max(0.6, 1.6 / k)}px`)
              .style("stroke-linejoin", "round");
          });
        }
      }

      // 3. Proportional Region Name Labels (appear after bubbles clear: 2.6x -> 3.0x)
      const regionLabelsLayer = d3.select("#map-city-labels-layer");
      if (regionLabelsLayer && !regionLabelsLayer.empty()) {
        if (k < 2.6) {
          regionLabelsLayer.style("opacity", "0");
        } else {
          const layerOpacity = Math.min(1, (k - 2.6) / 0.4);
          regionLabelsLayer.style("opacity", `${layerOpacity}`);

          const targetScreenFs = Math.min(13.5, Math.max(9.0, 8.5 + (k - 2.6) * 0.85));
          const targetStrokeWidth = Math.max(0.4, 2.2 / k);

          regionLabelsLayer.selectAll(".region-name-label").each(function() {
            const textEl = d3.select(this);
            const geomW = parseFloat(textEl.attr("data-geom-width") || 20);
            const nameLen = parseFloat(textEl.attr("data-name-len") || 8);
            const regionScreenWidth = geomW * k;
            const fitScreenFs = (regionScreenWidth * 0.92) / (nameLen * 0.55);
            const screenFs = Math.min(targetScreenFs, Math.max(8.5, fitScreenFs));
            const svgFs = screenFs / k;

            textEl
              .style("font-size", `${svgFs}px`)
              .style("stroke-width", `${targetStrokeWidth}px`)
              .style("opacity", "1");
          });
        }
      }

      // 4. Update Zoom Tier Badge & Dynamic Legend
      let tierName = "National Bubble View";
      if (k >= 2.8) {
        tierName = "County Shaded View";
      } else if (k >= 2.2) {
        tierName = "Morphing to Counties";
      }
      const badgeEl = document.getElementById("zoom-badge-text");
      if (badgeEl) badgeEl.textContent = `${k.toFixed(1)}x (${tierName})`;

      const isZoomedLegend = k >= 2.5;
      const newsLbl = document.getElementById("legend-news-label");
      const policyLbl = document.getElementById("legend-policy-label");
      const bothLegend = document.getElementById("legend-shape-both");
      if (newsLbl) newsLbl.textContent = isZoomedLegend ? "News (Blue County)" : "News (Navy Circle)";
      if (policyLbl) policyLbl.textContent = isZoomedLegend ? "Policy (Gold County)" : "Policy (Gold Square)";
      if (bothLegend) {
        bothLegend.classList.toggle("hidden", !(isZoomedLegend && activeCorpus === "all"));
      }
    }

    function handleZoom(event) {
      const { transform } = event;
      const k = transform.k;
      currentZoomK = k;

      // 1. Transform the master zoom group
      d3.select("#map-zoom-group").attr("transform", transform);

      // 2. Update dynamic county shading & bubble cross-fading
      updateCountyShading(k);

      // 3. Counter-scale state boundary & mesh stroke
      d3.selectAll(".state-boundary").style("stroke-width", `${Math.max(0.4, 1.2 / k)}px`);
      d3.selectAll(".state-mesh").style("stroke-width", `${Math.max(0.5, 1.4 / k)}px`);
      d3.selectAll(".county-mesh").style("stroke-width", `${Math.max(0.15, 0.35 / k)}px`);

      // 4. State 2-letter labels fade out smoothly at regional/county zoom
      const stateLabelsLayer = d3.select("#map-state-labels-layer");
      if (k >= 2.8) {
        stateLabelsLayer.style("opacity", "0");
      } else if (k >= 1.8) {
        stateLabelsLayer.style("opacity", `${Math.max(0, 1 - (k - 1.8) * 1.0)}`);
      } else {
        stateLabelsLayer.style("opacity", "0.7");
      }

      // 5. Counter-scale circle bubbles AND policy squares & stroke (shrink smoothly as you zoom in)
      const markerScale = k > 1.2 ? Math.pow(k, 1.05) : Math.pow(k, 0.85);
      d3.selectAll(".city-bubble").each(function() {
        const el = d3.select(this);
        const baseR = parseFloat(el.attr("data-base-r") || el.attr("r") || 10);
        const cx = parseFloat(el.attr("data-base-x") || el.attr("cx") || 0);
        const cy = parseFloat(el.attr("data-base-y") || el.attr("cy") || 0);
        const dx = parseFloat(el.attr("data-offset-x") || 0) / markerScale;
        const tag = this.tagName.toLowerCase();
        if (tag === "rect") {
          const r = baseR / markerScale;
          const x = cx + dx;
          el.attr("x", x - r).attr("y", cy - r).attr("width", r * 2).attr("height", r * 2).attr("rx", Math.max(0.6, r * 0.25));
        } else if (tag === "polygon") {
          const r = baseR / markerScale;
          const x = cx + dx;
          el.attr("points", `${x},${cy - r} ${x + r},${cy} ${x},${cy + r} ${x - r},${cy}`);
        } else {
          el.attr("cx", cx + dx);
          el.attr("r", baseR / markerScale);
        }
        el.style("stroke-width", `${Math.max(0.35, 1.8 / k)}px`);
      });

      // 6. Counter-scale bubble/diamond numeric text & keep centered on offset markers
      d3.selectAll(".bubble-count-text").each(function() {
        const el = d3.select(this);
        const baseFs = parseFloat(el.attr("data-base-fs") || 10);
        if (el.attr("data-base-x")) {
          const cx = parseFloat(el.attr("data-base-x"));
          const dx = parseFloat(el.attr("data-offset-x") || 0) / markerScale;
          el.attr("x", cx + dx);
        }
        el.style("font-size", `${Math.max(2.0, baseFs / markerScale)}px`);
      });
    }

    function refreshCorpusStatsAndControls() {
      const nTotal = NEWS_DATA.metadata?.total_sources || 0;
      const pTotal = POLICY_DATA.metadata?.total_sources || 0;
      const cTotal = COMBINED_DATA.metadata?.total_sources || 0;
      const lblAll = document.getElementById('corpus-lbl-all');
      const lblNews = document.getElementById('corpus-lbl-news');
      const lblPolicy = document.getElementById('corpus-lbl-policy');
      if (lblAll) lblAll.textContent = `All (${cTotal})`;
      if (lblNews) lblNews.textContent = `News (${nTotal})`;
      if (lblPolicy) lblPolicy.textContent = `Policy (${pTotal})`;

      ['all', 'news', 'policy'].forEach(mode => {
        const btn = document.getElementById(`corpus-btn-${mode}`);
        if (!btn) return;
        btn.classList.toggle('active', mode === activeCorpus);
      });

      const legNews = document.getElementById('legend-shape-news');
      const legPol = document.getElementById('legend-shape-policy');
      if (legNews) legNews.style.opacity = activeCorpus === 'policy' ? '0.32' : '1';
      if (legPol) legPol.style.opacity = activeCorpus === 'news' ? '0.32' : '1';

      const swDesc = document.getElementById('corpus-switcher-desc');
      const mapTitle = document.getElementById('map-heading-title');
      const mapSub = document.getElementById('map-heading-subtitle');
      const barTitle = document.getElementById('barchart-heading');
      const srcTitle = document.getElementById('stat-sources-title');
      const unitWord = activeCorpus === 'policy' ? 'Measures' : activeCorpus === 'news' ? 'Articles' : 'Records';

      if (activeCorpus === 'policy') {
        if (swDesc) swDesc.textContent = `Showing ${pTotal} dual-audited Policy measure instances (◆ diamonds) extracted from U.S. Policy Commons documents.`;
        if (mapTitle) mapTitle.textContent = 'Where Policy measures are documented';
        if (mapSub) mapSub.textContent = 'Diamonds (◆) show Policy measure instances. Marker size reflects measure count; color shows governing level.';
        if (barTitle) barTitle.textContent = 'Policy measures by year';
        if (srcTitle) srcTitle.textContent = 'Active Policy measures';
      } else if (activeCorpus === 'news') {
        if (swDesc) swDesc.textContent = `Showing ${nTotal} curated U.S. News articles (● circles) covering routing-app impacts and responses.`;
        if (mapTitle) mapTitle.textContent = 'Where News articles are filed';
        if (mapSub) mapSub.textContent = 'Circles (●) show News articles. Bubble size reflects article count; color shows governing level.';
        if (barTitle) barTitle.textContent = 'News articles by publication year';
        if (srcTitle) srcTitle.textContent = 'Saved News documents';
      } else {
        if (swDesc) swDesc.textContent = `Showing combined U.S. News articles (${nTotal} ● circles) and dual-audited Policy measure instances (${pTotal} ◆ diamonds).`;
        if (mapTitle) mapTitle.textContent = 'Where News articles & Policy measures are documented';
        if (mapSub) mapSub.textContent = 'Circles (●) = News articles; Diamonds (◆) = Policy measures. Same-city pairs appear side-by-side; color shows governing level.';
        if (barTitle) barTitle.textContent = 'News articles & Policy measures by year';
        if (srcTitle) srcTitle.textContent = 'Combined News + Policy';
      }

      if (DATA && DATA.metadata) {
        const _hdr = document.getElementById('stat-total-header'); if (_hdr) _hdr.textContent = `${DATA.metadata.total_sources} ${unitWord}`;
        document.getElementById('stat-sources').textContent = `${DATA.metadata.total_sources} ${unitWord}`;
        const mcSub = DATA.metadata.multi_city_sources ? `, ${DATA.metadata.multi_city_sources} multi-city` : '';
        document.getElementById('stat-sources-sub').textContent = `${DATA.metadata.localized_sources} mapped, ${DATA.metadata.nationwide_sources} national${mcSub}`;
        document.getElementById('stat-locations').textContent = `${DATA.metadata.unique_locations} Locations`;
        document.getElementById('stat-years').textContent = DATA.metadata.year_range;

        const govCounts = DATA.metadata.gov_counts || {};
        let topGov = 'City';
        let topCount = 0;
        let totalGov = 0;
        Object.entries(govCounts).forEach(([gov, count]) => {
          totalGov += count;
          if (count > topCount) {
            topCount = count;
            topGov = gov;
          }
        });
        const topPct = totalGov > 0 ? Math.round((topCount / totalGov) * 100) : 0;
        const govLabel = topGov.replace('Government: ', '');
        const govEl = document.getElementById('stat-governance');
        if (govEl) govEl.textContent = `${govLabel} (${topPct}%)`;
      }
    }

    function setCorpusMode(mode) {
      if (isPlaying) togglePlayTimeline();
      activeCorpus = mode;
      DATA = corpusDataset(mode);
      activeYearIndex = DATA.all_years.length; // Reset to All Years on corpus switch
      selectedLocation = null;
      selectedCountyFips = null;
      isNationwideSelected = false;
      isMultiCityMode = false;
      setNationwideHighlight(false);
      syncScopeToggleButtons();
      refreshCorpusStatsAndControls();
      initSliderTicks();
      document.getElementById('selected-year-badge').textContent = 'All Years';
      updateSelectedEraCard();
      updateNationwideHud();
      renderMap();
      renderLeaderboard();
      renderTimelineBarChart();
      document.getElementById('loc-badge-count').textContent = 'Select a place';
      document.getElementById('location-detail-content').innerHTML =
        '<p class="text-[#5F5D58] py-8 text-center">Click any marker on the map or any place under Most Active Places to view its records here.</p>';
    }

    function initDashboard() {
      refreshCorpusStatsAndControls();

      initSliderTicks();
      initHighPrecisionMap();
      renderLeaderboard();
      updateSelectedEraCard();
      updateNationwideHud();
      renderTimelineBarChart();

      const _jfi = document.getElementById('json-file-input'); if (_jfi) _jfi.addEventListener('change', handleFileUpload);
    }

    function initSliderTicks() {
      const ticksContainer = document.getElementById('slider-ticks');
      ticksContainer.innerHTML = '';
      
      const slider = document.getElementById('timeline-slider');
      slider.max = DATA.all_years.length; // index DATA.all_years.length = All Years
      slider.value = DATA.all_years.length;

      DATA.all_years.forEach((yr, idx) => {
        if (idx % 2 === 0 || idx === DATA.all_years.length - 1) {
          const span = document.createElement('span');
          span.textContent = "'" + yr.slice(2);
          ticksContainer.appendChild(span);
        }
      });
      const allSpan = document.createElement('span');
      allSpan.textContent = 'All';
      allSpan.className = 'font-bold text-amber-400';
      ticksContainer.appendChild(allSpan);
    }

    function getActiveYear() {
      if (activeYearIndex >= DATA.all_years.length) return 'ALL';
      return DATA.all_years[activeYearIndex];
    }

    function onTimelineChange(val) {
      activeYearIndex = parseInt(val);
      const activeYear = getActiveYear();
      
      document.getElementById('selected-year-badge').textContent = (activeYear === 'ALL') ? 'All Years' : activeYear;
      updateSelectedEraCard();
      updateNationwideHud();
      renderMap();
      renderLeaderboard();
      renderTimelineBarChart();
      if (selectedLocation) selectLocation(selectedLocation, false);
    }

    function selectYearFromBar(idx) {
      const targetIdx = (idx === activeYearIndex && idx < DATA.all_years.length)
        ? DATA.all_years.length
        : idx;
      const slider = document.getElementById('timeline-slider');
      if (slider) slider.value = targetIdx;
      onTimelineChange(targetIdx);
    }

    function renderTimelineBarChart() {
      const barsEl = document.getElementById('year-bars');
      const labelsEl = document.getElementById('year-labels');
      const allBtn = document.getElementById('barchart-all-btn');
      if (!barsEl || !labelsEl || !DATA || !Array.isArray(DATA.all_years)) return;

      const yearCounts = DATA.all_years.map(yr => {
        let cnt = (DATA.nationwide && DATA.nationwide.years && DATA.nationwide.years[yr]) || 0;
        if (DATA.multi_city && DATA.multi_city.years && DATA.multi_city.years[yr]) {
          cnt += DATA.multi_city.years[yr];
        }
        (DATA.locations || []).forEach(loc => {
          if (loc.years && loc.years[yr]) cnt += loc.years[yr];
        });
        return { yr, cnt };
      });

      const maxCnt = Math.max(1, ...yearCounts.map(d => d.cnt));
      const activeYear = getActiveYear();
      if (allBtn) {
        allBtn.classList.toggle('hidden', activeYear === 'ALL');
      }

      barsEl.innerHTML = '';
      labelsEl.innerHTML = '';

      yearCounts.forEach((d, idx) => {
        const isSelected = activeYear === d.yr;
        const isIncluded = activeYear === 'ALL' || isSelected || (isCumulativeMode && d.yr <= activeYear);
        const barHeightPx = d.cnt > 0 ? Math.max(4, Math.round((84 * d.cnt) / maxCnt)) : 0;

        const btn = document.createElement('button');
        btn.type = 'button';
        const barUnit = activeCorpus === 'policy'
          ? (d.cnt === 1 ? 'policy measure' : 'policy measures')
          : activeCorpus === 'news'
            ? (d.cnt === 1 ? 'news article' : 'news articles')
            : (d.cnt === 1 ? 'record' : 'records');
        btn.title = `${d.yr}: ${d.cnt} ${barUnit}`;
        btn.setAttribute('aria-pressed', String(isSelected));
        btn.onclick = () => selectYearFromBar(idx);
        btn.className = 'flex-1 h-full flex flex-col justify-end items-center rounded-t cursor-pointer focus:outline-none hover:bg-slate-200/60 px-0.5';

        const countSpan = document.createElement('span');
        countSpan.textContent = d.cnt > 0 ? String(d.cnt) : '';
        countSpan.className = 'text-[10px] leading-none mb-1 tabular-nums';
        countSpan.style.color = isSelected ? 'var(--blue)' : 'var(--ink)';
        if (isSelected) countSpan.style.fontWeight = '700';

        const bar = document.createElement('div');
        bar.setAttribute('aria-hidden', 'true');
        bar.style.height = `${barHeightPx}px`;
        bar.className = 'w-full rounded-t';
        if (isSelected) {
          bar.style.backgroundColor = 'var(--gold)';
          bar.style.boxShadow = '0 0 0 1.5px var(--blue)';
        } else if (isIncluded) {
          bar.style.backgroundColor = 'var(--blue)';
        } else {
          bar.style.backgroundColor = '#cbd5e1';
        }

        btn.append(countSpan, bar);
        barsEl.appendChild(btn);

        const lbl = document.createElement('div');
        lbl.className = 'flex-1 text-center truncate tabular-nums';
        lbl.style.color = isSelected ? 'var(--blue)' : 'var(--ink)';
        if (isSelected) lbl.style.fontWeight = '700';
        lbl.textContent = (idx % 2 === 0 || idx === yearCounts.length - 1 || isSelected) ? ("'" + d.yr.slice(2)) : '';
        labelsEl.appendChild(lbl);
      });
    }

    function toggleCumulativeMode() {
      isCumulativeMode = !isCumulativeMode;
      document.getElementById('mode-text').textContent = isCumulativeMode ? 'Cumulative Thru Year' : 'Single Year';
      document.getElementById('toggle-cumulative-btn').className = isCumulativeMode 
        ? 'bg-blue-600/30 text-blue-400 border border-blue-500/40 text-xs px-3 py-1.5 rounded-lg transition font-medium'
        : 'bg-slate-800 text-slate-300 border border-slate-700 text-xs px-3 py-1.5 rounded-lg transition font-medium';
      renderMap();
      renderLeaderboard();
      renderTimelineBarChart();
    }

    function togglePlayTimeline() {
      isPlaying = !isPlaying;
      const btnIcon = document.getElementById('play-btn-icon');
      const btnText = document.getElementById('play-btn-text');

      if (isPlaying) {
        btnIcon.textContent = '⏸';
        btnText.textContent = 'Pause';
        if (activeYearIndex >= DATA.all_years.length) activeYearIndex = 0;
        
        playInterval = setInterval(() => {
          activeYearIndex++;
          if (activeYearIndex > DATA.all_years.length) {
            activeYearIndex = DATA.all_years.length;
            togglePlayTimeline();
            return;
          }
          document.getElementById('timeline-slider').value = activeYearIndex;
          onTimelineChange(activeYearIndex);
        }, 1400);
      } else {
        btnIcon.textContent = '▶';
        btnText.textContent = 'Play Timeline';
        clearInterval(playInterval);
      }
    }

    function updateNationwideHud() {
      const year = getActiveYear();
      const badge = document.getElementById('nationwide-badge-count');
      const mcBadge = document.getElementById('multicity-badge-count');
      const desc = document.getElementById('nationwide-hud-desc');
      const nw = DATA.nationwide;
      const mc = DATA.multi_city;

      if (!nw) return;

      const countFor = (obj) => {
        if (!obj) return 0;
        if (year === 'ALL') return obj.total_count || 0;
        if (isCumulativeMode) {
          return Object.keys(obj.years || {}).reduce((acc, yr) => (yr <= year ? acc + obj.years[yr] : acc), 0);
        }
        return (obj.years && obj.years[year]) || 0;
      };

      const nwCount = countFor(nw);
      const mcCount = countFor(mc);
      const nounPlural = activeCorpus === 'policy' ? 'Policy measures' : activeCorpus === 'news' ? 'News articles' : 'News & Policy records';

      if (year === 'ALL') {
        badge.textContent = `${nwCount} National`;
        if (mcBadge) mcBadge.textContent = `${mcCount} Multi-City`;
        desc.textContent = isMultiCityMode
          ? `Showing jurisdictions named in multi-city ${nounPlural} on the map.`
          : isNationwideSelected
            ? `Showing U.S.-wide ${nounPlural} with no single city or state (federal rules, app-wide updates).`
            : `The primary map shows ${nounPlural} tied to a single city, county, or state. Use these toggles to inspect multi-city or nationwide entries.`;
      } else if (isCumulativeMode) {
        badge.textContent = `${nwCount} National Thru ${year}`;
        if (mcBadge) mcBadge.textContent = `${mcCount} Multi-City Thru ${year}`;
        desc.textContent = isMultiCityMode
          ? `Showing jurisdictions named in multi-city ${nounPlural} through ${year}.`
          : isNationwideSelected
            ? `Showing U.S.-wide ${nounPlural} through ${year}.`
            : `Showing localized ${nounPlural} through ${year}. Toggle Multi-City or National to inspect broader entries.`;
      } else {
        badge.textContent = `${nwCount} National in ${year}`;
        if (mcBadge) mcBadge.textContent = `${mcCount} Multi-City in ${year}`;
        desc.textContent = isMultiCityMode
          ? `Showing jurisdictions named in multi-city ${nounPlural} dated ${year}.`
          : isNationwideSelected
            ? `Showing U.S.-wide ${nounPlural} dated ${year}.`
            : `Showing localized ${nounPlural} dated ${year}. Toggle Multi-City (${mcCount}) or National (${nwCount}) to inspect broader entries.`;
      }
    }

    function setNationwideHighlight(active) {
      const countyPaths = document.querySelectorAll('.county-path');
      const stateBorders = document.querySelectorAll('.state-mesh, .state-boundary');
      countyPaths.forEach(p => {
        if (active || isNationwideSelected) {
          p.classList.add('nationwide-active');
        } else {
          p.classList.remove('nationwide-active');
        }
      });
      stateBorders.forEach(p => {
        if (active || isNationwideSelected) {
          p.classList.add('nationwide-active');
        } else {
          p.classList.remove('nationwide-active');
        }
      });
    }

    function articleAnchor(sourceId) {
      return 'doc-' + String(sourceId || 'row').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    }

    function articleSourceUrl(art) {
      const url = String((art && art.url) || '');
      if (url.startsWith('http://') || url.startsWith('https://')) return url;
      const id = String((art && art.source_id) || '');
      const match = id.match(/urn:contentItem:[A-Za-z0-9-]+/);
      if (!match) return '';
      return 'https://www.nexisuni.com/document/?pddocfullpath=' + encodeURIComponent('/shared/document/news/' + match[0]);
    }

    function openRecord(sourceId) {
      switchTab('database-view');
      const anchor = articleAnchor(sourceId);
      dbSearchQuery = '';
      dbActiveGov = '';
      dbActivePlace = '';
      dbActiveLayer = '';
      dbActiveScore = '';
      const search = document.getElementById('database-search');
      if (search) search.value = '';
      const place = document.getElementById('database-place-filter');
      if (place) place.value = '';
      const allRows = DATA.database || [];
      const item = allRows.find(r => r.source_id === sourceId || articleAnchor(r.source_id) === anchor);
      if (item && item.is_relevant === 0) {
        dbActiveCorpus = 'all';
      }
      if (typeof updateDbPillsUI === 'function') updateDbPillsUI();
      renderDatabase();
      requestAnimationFrame(() => {
        document.querySelectorAll('#database-body tr.marked').forEach(row => row.classList.remove('marked', 'bg-amber-500/10'));
        const row = document.getElementById(anchor);
        if (!row) return;
        row.classList.add('marked', 'bg-amber-500/10');
        row.scrollIntoView({ block: 'center', behavior: 'smooth' });
      });
    }

    function appendSourceLine(parent, art) {
      const source = document.createElement('div');
      source.className = 'text-[11px] text-slate-400 flex flex-wrap items-center gap-1.5';
      const publisher = art.publisher || art.authority || '';
      if (publisher) source.appendChild(document.createTextNode(publisher));
      if (art.source_id) {
        if (publisher) source.appendChild(document.createTextNode(', '));
        const record = document.createElement('button');
        record.type = 'button';
        record.className = 'text-blue-400 hover:text-blue-300 underline';
        record.textContent = 'Record';
        record.addEventListener('click', () => openRecord(art.source_id));
        source.appendChild(record);

        const extLink = document.createElement('a');
        extLink.href = 'news_database.html#' + articleAnchor(art.source_id);
        extLink.target = '_blank';
        extLink.className = 'text-slate-400 hover:text-white underline text-[10px] ml-1';
        extLink.textContent = 'DB ↗';
        source.appendChild(extLink);
      }
      parent.appendChild(source);
    }

    function appendArticleCard(parent, art) {
      if (art && art.corpus === 'policy') {
        const card = document.createElement('div');
        card.className = 'bg-slate-950/90 border border-amber-500/30 rounded-lg p-3 space-y-1.5 transition hover:border-amber-400/60';
        const top = document.createElement('div');
        top.className = 'flex flex-wrap items-center justify-between gap-1.5';
        const badgeLeft = document.createElement('div');
        badgeLeft.className = 'flex flex-wrap items-center gap-1.5';
        const pTag = document.createElement('span');
        pTag.className = 'text-[10px] font-bold uppercase tracking-wide text-amber-300 bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.5 rounded';
        pTag.textContent = `Policy ${art.measure_id || ''}`;
        badgeLeft.appendChild(pTag);
        if (art.year && art.year !== 'Unknown') {
          const yr = document.createElement('span');
          yr.className = 'text-[11px] font-bold text-slate-200 bg-slate-800 px-1.5 py-0.5 rounded';
          yr.textContent = art.year;
          badgeLeft.appendChild(yr);
        }
        if (art.lifecycle_status) {
          const st = document.createElement('span');
          st.className = 'text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-emerald-950/80 text-emerald-300 border border-emerald-800/60';
          st.textContent = art.lifecycle_status.replaceAll('_', ' ');
          badgeLeft.appendChild(st);
        }
        const gov = document.createElement('span');
        gov.className = 'text-[11px] text-blue-400 font-semibold';
        gov.textContent = String(art.gov || '').replace('Government: ', '');
        top.append(badgeLeft, gov);
        card.appendChild(top);

        if (art.codes && art.codes.length) {
          const cRow = document.createElement('div');
          cRow.className = 'flex flex-wrap gap-1';
          art.codes.forEach(c => {
            const chip = document.createElement('a');
            chip.href = `policy_measure_review.html?code=${encodeURIComponent(c)}`;
            chip.className = 'px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-950/70 text-blue-200 border border-blue-800/60 hover:bg-blue-900';
            chip.textContent = c;
            cRow.appendChild(chip);
          });
          card.appendChild(cRow);
        }

        if (art.sublocal_site) {
          const sub = document.createElement('div');
          sub.className = 'text-[11px] text-amber-200/90';
          sub.textContent = 'Site: ' + art.sublocal_site;
          card.appendChild(sub);
        }

        const desc = document.createElement('p');
        desc.className = 'text-white text-xs font-medium leading-relaxed';
        desc.textContent = art.summary || '';
        card.appendChild(desc);

        const docMeta = document.createElement('div');
        docMeta.className = 'text-[11px] text-slate-400';
        docMeta.textContent = `${art.title || 'Policy Document'}${art.publisher ? ' | ' + art.publisher : ''}`;
        card.appendChild(docMeta);

        const links = document.createElement('div');
        links.className = 'flex flex-wrap items-center gap-3 text-[11px] pt-0.5';
        const revLink = document.createElement('a');
        revLink.href = `policy_measure_review.html#${encodeURIComponent(art.measure_id || '')}`;
        revLink.className = 'text-amber-300 hover:text-white underline font-medium';
        revLink.textContent = 'Policy Measure DB →';
        links.appendChild(revLink);
        if (art.url) {
          const orig = document.createElement('a');
          orig.href = art.url;
          orig.target = '_blank';
          orig.rel = 'noreferrer';
          orig.className = 'text-blue-300 hover:text-white underline';
          orig.textContent = 'Original Source ↗';
          links.appendChild(orig);
        }
        card.appendChild(links);
        parent.appendChild(card);
        return;
      }

      const card = document.createElement('div');
      card.className = 'bg-slate-950/80 border border-slate-800 rounded-lg p-3 space-y-1.5 transition hover:border-slate-700';
      const top = document.createElement('div');
      top.className = 'flex items-center justify-between gap-2';
      const leftWrap = document.createElement('div');
      leftWrap.className = 'flex items-center gap-1.5';
      const nBadge = document.createElement('span');
      nBadge.className = 'text-[10px] font-bold uppercase tracking-wide text-sky-300 bg-sky-500/15 border border-sky-500/30 px-1.5 py-0.5 rounded';
      nBadge.textContent = '● News';
      const year = document.createElement('span');
      year.className = 'text-[11px] font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded';
      year.textContent = art.year || '';
      leftWrap.append(nBadge, year);
      const gov = document.createElement('span');
      gov.className = 'text-[11px] text-blue-400 font-semibold text-right';
      gov.textContent = String(art.gov || '').replace('Government: ', '');
      top.append(leftWrap, gov);
      const title = document.createElement('div');
      title.className = 'font-bold text-white text-xs leading-snug';
      const sourceUrl = articleSourceUrl(art);
      const titleLink = sourceUrl ? document.createElement('a') : document.createElement('span');
      titleLink.className = sourceUrl
        ? 'hover:text-blue-300 underline decoration-slate-600 underline-offset-2'
        : '';
      titleLink.textContent = art.title || 'Untitled';
      if (sourceUrl) {
        titleLink.href = sourceUrl;
        titleLink.target = '_blank';
        titleLink.rel = 'noreferrer';
      }
      title.appendChild(titleLink);
      card.append(top, title);
      appendSourceLine(card, art);
      if (art.summary) {
        const summary = document.createElement('p');
        summary.className = 'text-slate-300 text-[11px] leading-relaxed';
        summary.textContent = art.summary;
        card.appendChild(summary);
      }
      parent.appendChild(card);
    }

    function toggleNationwideScope() {
      setScopeMode(isNationwideSelected ? 'local' : 'national');
    }

    function updateSelectedEraCard() {
      const year = getActiveYear();
      const title = document.getElementById('era-title');
      const desc = document.getElementById('era-description');
      const noun = activeCorpus === 'policy' ? 'Policy measures' : activeCorpus === 'news' ? 'News articles' : 'combined News & Policy records';

      if (year === 'ALL') {
        title.textContent = `All ${noun} (${DATA.metadata.year_range})`;
        desc.textContent = `Showing ${DATA.metadata.total_sources} ${noun} across ${DATA.metadata.unique_locations} mapped places.`;
      } else if (isCumulativeMode) {
        title.textContent = `${noun[0].toUpperCase() + noun.slice(1)} through ${year}`;
        desc.textContent = `Showing ${noun} dated ${year} or earlier. Undated entries remain available in All Years.`;
      } else {
        title.textContent = `${noun[0].toUpperCase() + noun.slice(1)} from ${year}`;
        desc.textContent = `Showing ${noun} dated ${year}.`;
      }
    }

    // High-Precision D3 TopoJSON County & State Map Initializer
    function initHighPrecisionMap() {
      const svg = d3.select("#us-map-svg");
      const countiesLayer = svg.select("#map-counties-layer");
      const countyMeshLayer = svg.select("#map-county-mesh-layer");
      const statesLayer = svg.select("#map-states-layer");
      const stateMeshLayer = svg.select("#map-state-mesh-layer");
      const stateLabelsLayer = svg.select("#map-state-labels-layer");

      // Initialize D3 Zoom Behavior with trackpad, pinch & drag
      zoomBehavior = d3.zoom()
        .scaleExtent([1, 14])
        .translateExtent([[-150, -100], [1125, 710]])
        .on("zoom", handleZoom);

      svg.call(zoomBehavior);

      // Load canonical TopoJSON US Atlas with all 3,142 pre-projected counties
      const usAtlasUrl = "https://cdn.jsdelivr.net/npm/us-atlas@3/counties-albers-10m.json";

      d3.json(usAtlasUrl).then(us => {
        if (!us || !us.objects) return;
        usAtlasData = us;

        const path = d3.geoPath(); // Pre-projected Albers coordinates matching 975x610 viewport

        // 1. Render all 3,142 U.S. Counties (Clickable & Hoverable down to municipal precision)
        if (us.objects.counties) {
          const counties = topojson.feature(us, us.objects.counties).features;
          fipsFeatureMap = {};
          counties.forEach(f => {
            fipsFeatureMap[f.id] = f;
          });

          // Supplement CITY_TO_COUNTY automatically using D3 point-in-polygon for any city with (lat, lon)
          const pointInCounty = (pt, feature) => {
            const geom = feature && feature.geometry;
            if (!geom) return false;
            if (geom.type === 'Polygon') {
              return geom.coordinates.length > 0 && d3.polygonContains(geom.coordinates[0], pt);
            }
            if (geom.type === 'MultiPolygon') {
              return geom.coordinates.some(poly => poly.length > 0 && d3.polygonContains(poly[0], pt));
            }
            return false;
          };
          const allCorpusLocs = []
            .concat((window.NEWS_DASHBOARD_DATA && window.NEWS_DASHBOARD_DATA.locations) || [])
            .concat((window.POLICY_DASHBOARD_DATA && window.POLICY_DASHBOARD_DATA.locations) || [])
            .concat((DATA && DATA.locations) || []);
          allCorpusLocs.forEach(loc => {
            if (!loc || !loc.name || loc.name.includes('(State)')) return;
            if (CITY_TO_COUNTY[loc.name]) return;
            if (typeof loc.lat !== 'number' || typeof loc.lon !== 'number') return;
            const projected = projectCoords(loc.lat, loc.lon);
            if (!projected) return;
            const pt = [projected.x, projected.y];
            const match = counties.find(f => pointInCounty(pt, f));
            if (match && match.id) {
              if (!FIPS_TO_LOCATIONS[match.id]) FIPS_TO_LOCATIONS[match.id] = [];
              if (!FIPS_TO_LOCATIONS[match.id].includes(loc.name)) {
                FIPS_TO_LOCATIONS[match.id].push(loc.name);
              }
            }
          });

          countiesLayer.selectAll("path")
            .data(counties)
            .join("path")
            .attr("d", path)
            .attr("class", d => {
              const hasPolicy = FIPS_TO_LOCATIONS[d.id] ? "county-has-policy" : "";
              return `county-path ${hasPolicy}`;
            })
            .attr("id", d => "county-" + (d.id || ""))
            .on("mouseenter", function(event, d) {
              hoveredCountyFips = d.id;
              updateCountyShading(currentZoomK);
              handleCountyHover(event, d);
            })
            .on("mouseleave", () => {
              hoveredCountyFips = null;
              hideTooltip();
              updateCountyShading(currentZoomK);
            })
            .on("click", (event, d) => handleCountyClick(event, d, path));

          // Render Interior County Mesh (Crisp boundaries between adjacent counties)
          countyMeshLayer.append("path")
            .datum(topojson.mesh(us, us.objects.counties, (a, b) => a !== b))
            .attr("d", path)
            .attr("class", "county-mesh");

          renderActiveCountyLabels();
        }

        // 2. Render State Boundaries & Outer Nation Outline
        if (us.objects.states) {
          stateMeshLayer.append("path")
            .datum(topojson.mesh(us, us.objects.states, (a, b) => a !== b))
            .attr("d", path)
            .attr("class", "state-mesh");

          if (us.objects.nation) {
            statesLayer.append("path")
              .datum(topojson.feature(us, us.objects.nation))
              .attr("d", path)
              .attr("class", "state-boundary")
              .style("stroke", "#85857f")
              .style("stroke-width", "1.6px")
              .style("fill", "none");
          }
        }

        // 3. Render 2-Letter State Postal Codes (CA, TX, NY...)
        renderStateLabels();

        // 4. Render Localized City Bubbles, Count Badges & City Name Badges
        renderMap();
      }).catch(err => {
        console.warn("Could not load online TopoJSON, drawing vector fallback:", err);
        drawFallbackStates(statesLayer);
        renderMap();
      });
    }

    function renderStateLabels() {
      const stateLabelsLayer = d3.select("#map-state-labels-layer");
      stateLabelsLayer.selectAll("text").remove();
      Object.entries(STATE_CENTROIDS).forEach(([code, coords]) => {
        const pt = projectCoords(coords[1], coords[0]);
        if (pt && pt.x > 50 && pt.x < 925 && pt.y > 40 && pt.y < 570) {
          stateLabelsLayer.append("text")
            .attr("x", pt.x)
            .attr("y", pt.y)
            .attr("text-anchor", "middle")
            .attr("dominant-baseline", "central")
            .attr("fill", "#85857f")
            .attr("font-size", "10px")
            .attr("font-weight", "700")
            .attr("letter-spacing", "0.6px")
            .attr("opacity", "0.7")
            .text(code);
        }
      });
    }

    // Fallback vector states outline if offline
    function drawFallbackStates(statesLayer) {
      statesLayer.html(`
        <path d="M 140,95 L 220,95 L 300,95 L 380,95 L 450,90 L 520,80 L 580,75 L 610,65 L 670,60 L 720,70 L 760,60 L 800,85 L 830,120 L 860,110 L 880,140 L 860,170 L 840,195 L 830,240 L 800,280 L 800,320 L 780,360 L 790,410 L 770,440 L 760,490 L 730,460 L 700,430 L 640,430 L 580,450 L 530,460 L 490,520 L 460,540 L 420,490 L 370,460 L 320,440 L 250,440 L 190,420 L 140,360 L 110,320 L 100,240 L 90,170 L 110,120 Z" class="state-path" />
        <path d="M 230,95 L 220,440 M 340,95 L 340,450 M 470,95 L 460,530 M 590,80 L 580,450 M 710,65 L 700,430 M 120,220 L 830,220 M 150,330 L 800,330" stroke="#92928d" stroke-dasharray="3 3" opacity="0.4" fill="none" />
      `);
    }

    function handleCountyHover(event, d) {
      const stateCode = STATE_FIPS_MAP[d.id.slice(0, 2)] || "";
      const stateName = STATE_NAME_MAP[stateCode] || stateCode;
      const rawName = (d.properties && d.properties.name) ? d.properties.name : "County";
      const countyName = rawName + (rawName.toLowerCase().includes("city") || rawName.toLowerCase().includes("parish") || stateCode === "DC" ? "" : " County");

      const policy = getCountyActivePolicy(d.id);
      const title = `${countyName}, ${stateCode}`;
      const srcLabel = activeCorpus === 'policy' ? 'Policy Measures' : activeCorpus === 'news' ? 'News Articles' : 'News & Policy Records';
      let body = "";
      const clickHint = currentZoomK >= 2.8
        ? ''
        : 'Click to zoom into county view.';
      if (policy.count > 0) {
        const splitText = activeCorpus === 'all'
          ? `(${policy.newsCount} News · ${policy.policyCount} Policy)`
          : '';
        const localHint = currentZoomK >= 2.8
          ? 'Click county to inspect local records.'
          : 'Click to zoom and inspect local records.';
        body = `<div class="text-[#002676] font-bold mb-1">${policy.count} ${srcLabel} <span class="font-normal text-[#5F5D58]">${splitText}</span></div>` +
               `<div class="text-[#5F5D58]">Places: <strong class="text-[#141414]">${policy.cities.join(", ")}</strong></div>` +
               `<div class="text-[11px] text-[#5F5D58] mt-1">${localHint}</div>`;
      } else if (policy.statewideCount > 0) {
        body = `<div class="text-[#92400e] font-bold mb-1">${policy.statewideCount} Statewide ${srcLabel}</div>` +
               `<div class="text-[#5F5D58]">Jurisdiction: <strong class="text-[#141414]">${stateName}</strong></div>` +
               (clickHint ? `<div class="text-[11px] text-[#5F5D58] mt-1">${clickHint}</div>` : '');
      } else {
        body = `<div class="text-[#5F5D58] font-medium">Jurisdiction: ${stateName}</div>` +
               (clickHint ? `<div class="text-[#5F5D58] text-[11px] mt-0.5">${clickHint}</div>` : '');
      }
      showTooltip(event, title, body);
    }

    function handleCountyClick(event, d, path) {
      selectedCountyFips = d.id;
      const stateCode = STATE_FIPS_MAP[d.id.slice(0, 2)] || "";
      const stateName = STATE_NAME_MAP[stateCode] || stateCode;
      const rawName = (d.properties && d.properties.name) ? d.properties.name : "County";
      const countyName = rawName + (rawName.toLowerCase().includes("city") || rawName.toLowerCase().includes("parish") || stateCode === "DC" ? "" : " County");

      // Smoothly zoom in to the centroid of this county if from national view
      const centroid = path.centroid(d);
      if (centroid && !isNaN(centroid[0]) && !isNaN(centroid[1])) {
        if (currentZoomK < 2.8) {
          zoomToCoords(centroid[0], centroid[1], 4.8);
        }
      }

      const policy = getCountyActivePolicy(d.id);
      updateCountyShading(currentZoomK);

      if (policy.locations && policy.locations.length === 1) {
        selectLocation(policy.locations[0], false);
      } else if (policy.locations && policy.locations.length > 1) {
        renderCountyMultiLocationView(countyName, stateCode, policy);
      } else {
        // Present county jurisdiction overview card
        selectedLocation = null;
        if (isNationwideSelected) {
          isNationwideSelected = false;
          setNationwideHighlight(false);
          syncScopeToggleButtons();
          updateNationwideHud();
          renderMap();
        }

        document.getElementById('loc-badge-count').textContent = `County Overview`;
        document.getElementById('loc-badge-count').className = 'text-xs font-bold text-[#002676] bg-white px-2.5 py-0.5 rounded-full border border-[#E7E4DF]';

        const detailDiv = document.getElementById('location-detail-content');
        detailDiv.innerHTML = `
          <div class="bg-white p-3.5 rounded-lg border border-[#E7E4DF] text-xs mb-3 space-y-2">
            <div class="font-bold text-[#002676] text-sm">
              ${countyName}, ${stateCode}
            </div>
            <div class="text-[11px] text-[#5F5D58]">FIPS: ${d.id} · State: ${stateName}</div>
            <p class="text-[#5F5D58] text-xs leading-relaxed mt-2">
              No specific municipal or county records were mapped directly inside this county in the research corpus.
            </p>
          </div>
        `;
      }
    }

    function renderCountyMultiLocationView(countyName, stateCode, policy, activeLocName = null) {
      selectedLocation = null;
      const activeYear = getActiveYear();
      const getLocArticles = (loc) => {
        const list = loc.articles || [];
        if (activeYear === 'ALL') return list;
        if (isCumulativeMode) return list.filter(a => a.year <= activeYear);
        return list.filter(a => a.year === activeYear);
      };

      const locsSorted = [...policy.locations]
        .map(loc => ({ loc, arts: getLocArticles(loc) }))
        .filter(item => item.arts.length > 0)
        .sort((a, b) => b.arts.length - a.arts.length);

      const shownItems = activeLocName
        ? locsSorted.filter(item => item.loc.name === activeLocName)
        : locsSorted;
      const totalShown = shownItems.reduce((sum, item) => sum + item.arts.length, 0);

      const badge = document.getElementById('loc-badge-count');
      if (badge) {
        badge.textContent = `${totalShown} ${totalShown === 1 ? 'Record' : 'Records'}`;
        badge.className = 'text-xs font-bold text-[#002676] bg-white px-2.5 py-0.5 rounded-full border border-[#E7E4DF]';
      }

      const detailDiv = document.getElementById('location-detail-content');
      detailDiv.innerHTML = '';

      const header = document.createElement('div');
      header.className = 'bg-white p-3 rounded-lg border border-[#E7E4DF] text-xs mb-3';
      header.innerHTML = `
        <div class="font-bold text-[#002676] text-sm">${countyName}, ${stateCode}</div>
        <div class="text-[11px] text-[#5F5D58] mt-0.5">${locsSorted.length} places in this county · click a place to filter</div>
        <div id="county-place-pills" class="flex flex-wrap gap-1.5 mt-2"></div>
      `;
      detailDiv.appendChild(header);

      const pillsWrap = header.querySelector('#county-place-pills');
      const allBtn = document.createElement('button');
      allBtn.type = 'button';
      allBtn.textContent = `All (${locsSorted.reduce((s, x) => s + x.arts.length, 0)})`;
      allBtn.className = 'px-2.5 py-0.5 rounded-full text-[11px] font-bold cursor-pointer';
      allBtn.style.cssText = !activeLocName
        ? 'background:#002676; color:#ffffff; border:1px solid #002676;'
        : 'background:#F5F3EF; color:#002676; border:1px solid #E7E4DF;';
      allBtn.onclick = () => renderCountyMultiLocationView(countyName, stateCode, policy, null);
      pillsWrap.appendChild(allBtn);

      locsSorted.forEach(({ loc, arts }) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = `${loc.name.split(',')[0]} (${arts.length})`;
        btn.className = 'px-2.5 py-0.5 rounded-full text-[11px] font-semibold cursor-pointer';
        btn.style.cssText = activeLocName === loc.name
          ? 'background:#002676; color:#ffffff; border:1px solid #002676;'
          : 'background:#F5F3EF; color:#002676; border:1px solid #E7E4DF;';
        btn.onclick = () => renderCountyMultiLocationView(countyName, stateCode, policy, loc.name);
        pillsWrap.appendChild(btn);
      });

      shownItems.forEach(({ loc, arts }) => {
        if (!activeLocName) {
          const subHdr = document.createElement('div');
          subHdr.className = 'text-[11px] font-bold uppercase tracking-wider text-[#5F5D58] mt-3 mb-1.5';
          subHdr.textContent = `${loc.name} (${arts.length})`;
          detailDiv.appendChild(subHdr);
        }
        arts.forEach(art => appendArticleCard(detailDiv, art));
      });
    }

    function renderMap() {
      const bubbleLayer = document.getElementById('map-bubbles-layer');
      const bubbleLabelsLayer = document.getElementById('map-bubble-labels-layer');
      const cityLabelsLayer = document.getElementById('map-city-labels-layer');
      bubbleLayer.innerHTML = '';
      bubbleLabelsLayer.innerHTML = '';
      if (cityLabelsLayer) cityLabelsLayer.innerHTML = '';
      const activeYear = getActiveYear();
      const coordUsageMap = {};

      if (isNationwideSelected && DATA.nationwide) {
        const nw = DATA.nationwide;
        let count = 0;
        if (activeYear === 'ALL') {
          count = nw.total_count || (nw.articles ? nw.articles.length : 0);
        } else if (isCumulativeMode) {
          count = Object.keys(nw.years || {}).reduce((acc, yr) => (yr <= activeYear ? acc + nw.years[yr] : acc), 0);
        } else {
          count = (nw.years && nw.years[activeYear]) || 0;
        }
        const center = projectCoords(39.8, -98.5);
        if (center && count > 0) {
          const baseRadius = Math.min(48, Math.max(24, Math.sqrt(count) * 5.2));
          const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
          g.setAttribute('class', 'cursor-pointer');
          g.onclick = () => toggleNationwideScope();

          const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
          circle.setAttribute('cx', center.x);
          circle.setAttribute('cy', center.y);
          circle.setAttribute('r', baseRadius / Math.pow(currentZoomK, 0.42));
          circle.setAttribute('data-base-r', baseRadius);
          circle.setAttribute('fill', '#38bdf8');
          circle.setAttribute('fill-opacity', '0.78');
          circle.setAttribute('stroke', '#0284c7');
          circle.setAttribute('stroke-width', Math.max(1.2, 2.5 / currentZoomK));
          circle.setAttribute('class', 'city-bubble');
          circle.onmouseenter = (e) => {
            showTooltip(e, `<strong class="text-white">United States (National &amp; Platform-Wide)</strong>`,
              `<span class="text-sky-300 font-semibold">${count} articles</span>`);
          };
          circle.onmouseleave = hideTooltip;
          g.appendChild(circle);
          bubbleLayer.appendChild(g);

          const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
          text.setAttribute('x', center.x);
          text.setAttribute('y', center.y + 1);
          text.setAttribute('text-anchor', 'middle');
          text.setAttribute('dominant-baseline', 'central');
          text.setAttribute('fill', '#082f49');
          text.setAttribute('data-base-fs', 15);
          text.setAttribute('font-size', `${Math.max(8, 15 / Math.pow(currentZoomK, 0.35))}px`);
          text.setAttribute('font-weight', 'bold');
          text.setAttribute('class', 'bubble-count-text pointer-events-none select-none');
          text.textContent = count;
          bubbleLabelsLayer.appendChild(text);
        }
        return;
      }

      getActiveMapLocations().forEach(loc => {
        const countForLoc = (subLoc) => {
          if (!subLoc) return 0;
          if (activeYear === 'ALL') return subLoc.total_count || 0;
          if (isCumulativeMode) {
            return Object.keys(subLoc.years || {}).reduce((acc, yr) => (yr <= activeYear ? acc + subLoc.years[yr] : acc), 0);
          }
          return (subLoc.years && subLoc.years[activeYear]) || 0;
        };

        const coords = projectCoords(loc.lat, loc.lon);
        if (!coords) return;

        const countyInfo = CITY_TO_COUNTY[loc.name];
        const countyLabel = countyInfo ? ` (${countyInfo.county})` : '';

        const isStateLoc = Boolean(loc.name && loc.name.includes('(State)'));
        const markerScaleNow = currentZoomK > 1.2 ? Math.pow(currentZoomK, 1.05) : Math.pow(currentZoomK, 0.85);

        const getBaseRadius = (count) => (activeYear === 'ALL')
          ? Math.min(28, Math.max(7.5, Math.sqrt(count) * 5.6))
          : Math.min(25, Math.max(8, Math.sqrt(count) * 8.5));

        const drawMarker = (shape, subLoc, count, offsetXBase) => {
          if (count <= 0) return;
          const govType = getLocationGov(subLoc);
          const isPolicy = shape === 'diamond';
          const fillColor = isPolicy ? '#FDB515' : '#002676';
          const strokeColor = isPolicy ? '#002676' : '#ffffff';
          const baseRadius = getBaseRadius(count);
          const rScaled = baseRadius / markerScaleNow;
          const dx = offsetXBase / markerScaleNow;
          const drawX = coords.x + dx;
          const drawY = coords.y;

          const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
          g.setAttribute('class', 'cursor-pointer');
          if (isStateLoc) {
            g.setAttribute('data-is-state', '1');
            if (currentZoomK >= 2.2) {
              g.style.opacity = '0';
              g.style.pointerEvents = 'none';
            }
          }
          g.onclick = () => selectLocation(loc, true);

          let shapeEl;
          if (isPolicy) {
            const sR = rScaled * 0.96;
            shapeEl = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
            shapeEl.setAttribute('x', drawX - sR);
            shapeEl.setAttribute('y', drawY - sR);
            shapeEl.setAttribute('width', sR * 2);
            shapeEl.setAttribute('height', sR * 2);
            shapeEl.setAttribute('rx', Math.max(1.5, sR * 0.25));
            shapeEl.setAttribute('data-base-r', baseRadius * 0.96);
          } else {
            shapeEl = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
            shapeEl.setAttribute('cx', drawX);
            shapeEl.setAttribute('cy', drawY);
            shapeEl.setAttribute('r', rScaled);
            shapeEl.setAttribute('data-base-r', baseRadius);
          }
          shapeEl.setAttribute('data-base-x', coords.x);
          shapeEl.setAttribute('data-base-y', coords.y);
          shapeEl.setAttribute('data-offset-x', offsetXBase);
          shapeEl.setAttribute('fill', fillColor);
          shapeEl.setAttribute('fill-opacity', (activeYear !== 'ALL' && !isCumulativeMode) ? '0.95' : '0.9');
          shapeEl.setAttribute('stroke', strokeColor);
          shapeEl.setAttribute('stroke-width', Math.max(0.8, 1.8 / currentZoomK));
          shapeEl.setAttribute('class', 'city-bubble');

          const kindLabel = isPolicy
            ? `<span class="font-bold" style="color:#92400e;">■ ${count} Policy ${count === 1 ? 'measure' : 'measures'}</span>`
            : `<span class="font-bold" style="color:#002676;">● ${count} News ${count === 1 ? 'article' : 'articles'}</span>`;
          const pairHint = (activeCorpus === 'all' && loc.news_loc && loc.policy_loc)
            ? `<div class="text-[11px] text-[#5F5D58] mt-0.5">City total: ${countForLoc(loc.news_loc)} News + ${countForLoc(loc.policy_loc)} Policy</div>`
            : '';

          shapeEl.onmouseenter = (e) => {
            showTooltip(e, `<strong>${loc.name}</strong>${countyLabel}`,
              `${kindLabel} (${govType})${pairHint}`);
          };
          shapeEl.onmouseleave = hideTooltip;

          g.appendChild(shapeEl);
          bubbleLayer.appendChild(g);

          if (baseRadius >= 8.5) {
            const baseFontSize = baseRadius > 14 ? 10.5 : 8.5;
            const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
            text.setAttribute('x', drawX);
            text.setAttribute('y', drawY + 0.5);
            text.setAttribute('data-base-x', coords.x);
            text.setAttribute('data-offset-x', offsetXBase);
            text.setAttribute('text-anchor', 'middle');
            text.setAttribute('dominant-baseline', 'central');
            text.setAttribute('fill', isPolicy ? '#002676' : '#ffffff');
            text.setAttribute('data-base-fs', baseFontSize);
            text.setAttribute('font-size', `${Math.max(2.0, baseFontSize / markerScaleNow)}px`);
            text.setAttribute('font-weight', 'bold');
            text.setAttribute('class', 'bubble-count-text pointer-events-none select-none');
            if (isStateLoc) {
              text.setAttribute('data-is-state', '1');
              if (currentZoomK >= 2.2) text.style.opacity = '0';
            }
            text.textContent = count;
            bubbleLabelsLayer.appendChild(text);
          }
        };

        let totalActiveHere = 0;
        if (activeCorpus === 'news') {
          const nCnt = countForLoc(loc);
          totalActiveHere = nCnt;
          drawMarker('circle', loc, nCnt, 0);
        } else if (activeCorpus === 'policy') {
          const pCnt = countForLoc(loc);
          totalActiveHere = pCnt;
          drawMarker('diamond', loc, pCnt, 0);
        } else {
          const nCnt = countForLoc(loc.news_loc);
          const pCnt = countForLoc(loc.policy_loc);
          totalActiveHere = nCnt + pCnt;
          if (nCnt > 0 && pCnt > 0) {
            // Place circle & square cleanly side-by-side based on their actual radii
            const sep = (getBaseRadius(nCnt) + getBaseRadius(pCnt)) * 0.58;
            drawMarker('circle', loc.news_loc, nCnt, -sep);
            drawMarker('diamond', loc.policy_loc, pCnt, sep);
          } else if (nCnt > 0) {
            drawMarker('circle', loc.news_loc, nCnt, 0);
          } else if (pCnt > 0) {
            drawMarker('diamond', loc.policy_loc, pCnt, 0);
          }
        }

        if (totalActiveHere === 0) return;
      });

      renderActiveCountyLabels();

      // Synchronize county shading & bubble cross-fade for active timeframe
      updateCountyShading(currentZoomK);
    }

    function renderActiveCountyLabels() {
      const cityLabelsLayer = document.getElementById('map-city-labels-layer');
      if (!cityLabelsLayer || typeof d3 === 'undefined') return;
      cityLabelsLayer.innerHTML = '';

      const geoPath = d3.geoPath();
      Object.keys(FIPS_TO_LOCATIONS).forEach(fips => {
        const feature = fipsFeatureMap[fips];
        if (!feature) return;
        const policy = getCountyActivePolicy(fips);
        if (policy.count <= 0) return;

        const centroid = geoPath.centroid(feature);
        const bounds = geoPath.bounds(feature);
        if (!centroid || isNaN(centroid[0]) || isNaN(centroid[1])) return;

        const stateCode = STATE_FIPS_MAP[fips.slice(0, 2)] || '';
        const rawName = (feature.properties && feature.properties.name) ? feature.properties.name : '';
        if (!rawName) return;
        const countyLabel = rawName + (
          rawName.toLowerCase().includes('city') ||
          rawName.toLowerCase().includes('parish') ||
          rawName.toLowerCase().includes('borough') ||
          stateCode === 'DC'
            ? ''
            : ' County'
        );
        const geomWidth = Math.max(10, bounds[1][0] - bounds[0][0]);

        const labelText = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        labelText.setAttribute('x', centroid[0]);
        labelText.setAttribute('y', centroid[1]);
        labelText.setAttribute('class', 'region-name-label pointer-events-none select-none');
        labelText.setAttribute('data-geom-width', geomWidth);
        labelText.setAttribute('data-name-len', countyLabel.length);
        labelText.textContent = countyLabel;
        cityLabelsLayer.appendChild(labelText);
      });
    }

    function renderLeaderboard() {
      const leaderboardDiv = document.getElementById('locations-leaderboard');
      leaderboardDiv.innerHTML = '';
      const activeYear = getActiveYear();

      // Collect counts for active view
      const countLocInTimeframe = (subLoc) => {
        if (!subLoc) return 0;
        if (activeYear === 'ALL') return subLoc.total_count || 0;
        if (isCumulativeMode) {
          return Object.keys(subLoc.years || {}).reduce((acc, yr) => (yr <= activeYear ? acc + subLoc.years[yr] : acc), 0);
        }
        return (subLoc.years && subLoc.years[activeYear]) || 0;
      };

      const rankedLocs = [];
      getActiveMapLocations().forEach(loc => {
        const count = countLocInTimeframe(loc);
        if (count > 0) {
          const nPart = activeCorpus === 'news' ? count : activeCorpus === 'policy' ? 0 : countLocInTimeframe(loc.news_loc);
          const pPart = activeCorpus === 'policy' ? count : activeCorpus === 'news' ? 0 : countLocInTimeframe(loc.policy_loc);
          rankedLocs.push({ name: loc.name, count, nPart, pPart, raw: loc });
        }
      });

      rankedLocs.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
      const maxCount = rankedLocs.length > 0 ? rankedLocs[0].count : 1;

      if (rankedLocs.length === 0) {
        leaderboardDiv.innerHTML = '<div class="text-xs text-slate-500 text-center py-4">No local entries recorded for this year.</div>';
        return;
      }

      rankedLocs.slice(0, 10).forEach((item, idx) => {
        const pct = Math.min(100, Math.round((item.count / maxCount) * 100));
        const row = document.createElement('div');
        row.className = 'cursor-pointer p-1.5 rounded hover:bg-slate-800/60 transition text-xs';
        row.onclick = () => selectLocation(item.raw, true);

        let splitLabel = `${item.count}`;
        if (activeCorpus === 'news') {
          splitLabel = `● ${item.count}`;
        } else if (activeCorpus === 'policy') {
          splitLabel = `◆ ${item.count}`;
        } else if (item.nPart > 0 && item.pPart > 0) {
          splitLabel = `${item.count} (${item.nPart} News, ${item.pPart} Policy)`;
        } else if (item.pPart > 0) {
          splitLabel = `${item.count} (◆${item.pPart})`;
        } else {
          splitLabel = `${item.count} (●${item.nPart})`;
        }

        row.innerHTML = `
          <div class="flex items-center justify-between mb-1 gap-2">
            <span class="font-medium text-slate-200 truncate">
              <span class="text-slate-500 mr-1.5">#${idx + 1}</span> ${item.name}
            </span>
            <span class="font-bold text-white bg-slate-800 px-1.5 py-0.2 rounded shrink-0 tabular-nums">${splitLabel}</span>
          </div>
          <div class="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
            <div class="bg-blue-500 h-full rounded-full transition-all duration-300" style="width: ${pct}%"></div>
          </div>
        `;
        leaderboardDiv.appendChild(row);
      });
    }

    function selectLocation(loc, shouldZoom = true) {
      selectedLocation = loc;
      if (isNationwideSelected) {
        isNationwideSelected = false;
        setNationwideHighlight(false);
        syncScopeToggleButtons();
        updateNationwideHud();
        renderMap();
      }

      if (shouldZoom !== false) {
        const coords = projectCoords(loc.lat, loc.lon);
        if (coords) zoomToCoords(coords.x, coords.y, 4.8);
      }

      const activeYear = getActiveYear();
      let articles = [];
      if (activeYear === 'ALL') {
        articles = loc.articles;
      } else if (isCumulativeMode) {
        articles = loc.articles.filter(a => a.year <= activeYear);
      } else {
        articles = loc.articles.filter(a => a.year === activeYear);
      }

      if (loc.policyMeasure && typeof policyOverview !== 'undefined') {
        policyOverview.renderLocation(loc.policyMeasure);
        return;
      }

      const countyInfo = CITY_TO_COUNTY[loc.name];
      const countySubtitle = countyInfo ? `County Jurisdiction: ${countyInfo.county}` : 'Local municipal regulations and traffic interventions.';

      const nInView = articles.filter(a => a.corpus !== 'policy').length;
      const pInView = articles.filter(a => a.corpus === 'policy').length;
      const badgeLabel = activeCorpus === 'policy'
        ? `${pInView} ${pInView === 1 ? 'Measure' : 'Measures'}`
        : activeCorpus === 'news'
          ? `${nInView} ${nInView === 1 ? 'Article' : 'Articles'}`
          : [nInView ? `${nInView} News` : '', pInView ? `${pInView} Policy` : ''].filter(Boolean).join(', ') || '0 Records';

      document.getElementById('loc-badge-count').textContent = badgeLabel;
      document.getElementById('loc-badge-count').className = 'text-xs font-bold text-blue-400 bg-blue-500/10 px-2.5 py-0.5 rounded-full border border-blue-500/20';

      const detailDiv = document.getElementById('location-detail-content');
      detailDiv.innerHTML = `
        <div class="bg-slate-950 p-2.5 rounded-lg border border-slate-800 text-xs mb-3">
          <div class="font-bold text-white text-sm flex items-center justify-between">
            <span>${loc.name}</span>
            ${countyInfo ? `<span class="text-[10px] text-blue-400 font-mono font-normal">FIPS: ${Array.isArray(countyInfo.fips) ? countyInfo.fips.join(', ') : countyInfo.fips}</span>` : ''}
          </div>
          <div class="text-[11px] text-slate-400 mt-0.5">${countySubtitle}</div>
        </div>
      `;

      if (articles.length === 0) {
        detailDiv.innerHTML += '<div class="text-slate-500 text-center py-6">No articles recorded for this timeframe.</div>';
        return;
      }

      articles.forEach(art => appendArticleCard(detailDiv, art));
    }

    function showTooltip(event, title, body) {
      const tip = document.getElementById('map-tooltip');
      document.getElementById('tooltip-title').innerHTML = title;
      document.getElementById('tooltip-body').innerHTML = body;
      const box = tip.parentElement ? tip.parentElement.getBoundingClientRect() : null;
      if (box) {
        const relX = Math.max(8, Math.min(box.width - 240, event.clientX - box.left + 14));
        const relY = Math.max(8, Math.min(box.height - 80, event.clientY - box.top - 24));
        tip.style.left = relX + 'px';
        tip.style.top = relY + 'px';
      } else {
        tip.style.left = (event.pageX + 12) + 'px';
        tip.style.top = (event.pageY - 28) + 'px';
      }
      tip.classList.remove('hidden');
    }

    function hideTooltip() {
      document.getElementById('map-tooltip').classList.add('hidden');
    }
