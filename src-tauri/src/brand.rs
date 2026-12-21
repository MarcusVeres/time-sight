// THE BRAND: the app's name and the short word its files take, from brand.json at the root (one place: the product,
// Time Sight, and its private lab, All Sight, differ by that file and tauri.conf.json only). A core or a file either app
// made opens in both: KNOWN are every brand's words, this one's first.

use serde::Deserialize;
use std::sync::OnceLock;

#[derive(Deserialize)]
pub struct Brand {
    pub name: String,
    pub file: String,
}

pub fn brand() -> &'static Brand {
    static BRAND: OnceLock<Brand> = OnceLock::new();
    BRAND.get_or_init(|| serde_json::from_str(include_str!("../../brand.json")).expect("brand.json is valid"))
}

/// The words a core's database and a file's kind may carry: this brand's first.
pub fn known() -> Vec<String> {
    let mut all = vec![brand().file.clone()];
    for other in ["timesight", "allsight"] {
        if !all.iter().any(|f| f == other) {
            all.push(other.into());
        }
    }
    all
}

/// "allsight" -> "allsight.db": the name a new core's database gets.
pub fn database() -> String {
    format!("{}.db", brand().file)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn this_brand_comes_first_and_both_are_known() {
        let all = known();
        assert_eq!(all[0], brand().file);
        assert!(all.contains(&"timesight".to_string()) && all.contains(&"allsight".to_string()) && all.len() == 2);
    }
}
