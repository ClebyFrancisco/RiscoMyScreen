use crate::protocol::DEFAULT_PAGE_ID;

#[derive(Debug, Clone)]
#[allow(dead_code)]
pub struct Session {
    pub page_id: String,
}

impl Session {
    pub fn new() -> Self {
        Self {
            page_id: DEFAULT_PAGE_ID.into(),
        }
    }
}
