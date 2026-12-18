alter table ototr_legal_private.reviews add constraint legal_acceptance_requires_recommendation
  check (decision <> 'accepted' or (choice is not null and choice = 0));
